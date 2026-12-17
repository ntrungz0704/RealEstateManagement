import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { applyAuthMigrations } from "../src/core/db/migrate.js";
import { createSqliteConnection } from "../src/core/db/sqlite.js";

function extractSessionCookie(
  setCookieHeader: string | string[] | undefined,
): string {
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader[0]
    : setCookieHeader;
  if (!raw) throw new Error("Missing Set-Cookie header");
  return raw.split(";")[0] ?? "";
}

describe("PBI-001 Single-user Authentication", () => {
  let currentTime = new Date("2026-12-17T08:00:00.000Z");
  let built: BuiltApp | undefined;

  async function createTestApp(dbPath = ":memory:"): Promise<BuiltApp> {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: dbPath,
      SESSION_TIMEOUT_HOURS: "24",
      LOGIN_MAX_ATTEMPTS: "5",
      LOGIN_LOCKOUT_MINUTES: "15",
    });
    return buildApp({
      env,
      logger: false,
      clock: () => new Date(currentTime.getTime()),
    });
  }

  beforeEach(async () => {
    currentTime = new Date("2026-12-17T08:00:00.000Z");
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  afterAll(async () => {
    if (built) {
      await built.app.close();
    }
  });

  it("handles first-time setup, blocks second setup, hashes password, and never returns passwordHash", async () => {
    built = await createTestApp();

    const statusBefore = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/status",
    });
    expect(statusBefore.statusCode).toBe(200);
    expect(statusBefore.json().data).toEqual({
      isInitialized: false,
      authenticated: false,
    });

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "StrongPassword123!" },
    });
    expect(setupRes.statusCode).toBe(201);
    const setupBody = setupRes.json();
    expect(setupBody.data.user.username).toBe("admin");
    expect(setupBody.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(setupBody)).not.toContain("StrongPassword123!");

    // Verify plaintext password is never stored in DB
    const dbRow = await built.dbConn.client.execute(
      "SELECT password_hash FROM user_accounts WHERE username = 'admin'",
    );
    const storedHash = String(dbRow.rows[0]?.password_hash ?? "");
    expect(storedHash.startsWith("scrypt$")).toBe(true);
    expect(storedHash).not.toContain("StrongPassword123!");

    // Block second setup (strict single-user)
    const secondSetup = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "other", password: "OtherPassword123!" },
    });
    expect(secondSetup.statusCode).toBe(409);
  });

  it("enforces session validation, 24-hour expiration, logout invalidation, and protected endpoints", async () => {
    built = await createTestApp();

    // Unauthenticated request to protected endpoint returns 401
    const unauthMe = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
    });
    expect(unauthMe.statusCode).toBe(401);

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "owner", password: "SecretPassword99!" },
    });
    const cookie = extractSessionCookie(setupRes.headers["set-cookie"]);
    expect(String(setupRes.headers["set-cookie"])).toContain("HttpOnly");
    expect(String(setupRes.headers["set-cookie"])).toContain("SameSite=Strict");

    // Valid session accepted
    const validMe = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie },
    });
    expect(validMe.statusCode).toBe(200);
    expect(validMe.json().data.user.username).toBe("owner");

    // Invalid session rejected
    const invalidMe = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: "re_session=invalid-token-value" },
    });
    expect(invalidMe.statusCode).toBe(401);

    // Advance clock by 23h 59m -> still valid
    currentTime = new Date(currentTime.getTime() + (24 * 60 - 1) * 60 * 1000);
    const beforeExpiry = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie },
    });
    expect(beforeExpiry.statusCode).toBe(200);

    // Advance clock past 24h -> expired & rejected
    currentTime = new Date(currentTime.getTime() + 2 * 60 * 1000);
    const afterExpiry = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie },
    });
    expect(afterExpiry.statusCode).toBe(401);

    // Login again and verify logout invalidates session
    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "SecretPassword99!" },
    });
    expect(loginRes.statusCode).toBe(200);
    const freshCookie = extractSessionCookie(loginRes.headers["set-cookie"]);

    const logoutRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: { cookie: freshCookie },
    });
    expect(logoutRes.statusCode).toBe(200);

    const afterLogout = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: freshCookie },
    });
    expect(afterLogout.statusCode).toBe(401);
  });

  it("enforces 5 consecutive failed attempts lockout for 15 minutes and resets counter on success", async () => {
    built = await createTestApp();
    await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "owner", password: "ValidPassword123!" },
    });

    // Wrong username and wrong password produce identical generic error
    const wrongUser = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "nonexistent", password: "ValidPassword123!" },
    });
    const wrongPass = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "WrongPassword" },
    });
    expect(wrongUser.statusCode).toBe(401);
    expect(wrongPass.statusCode).toBe(401);
    expect(wrongUser.json().error.message).toBe(wrongPass.json().error.message);

    // Successful login resets failure counter (attempts were 2 -> now 0)
    const okLogin = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "ValidPassword123!" },
    });
    expect(okLogin.statusCode).toBe(200);

    // 4 consecutive failures -> 401
    for (let i = 0; i < 4; i++) {
      const failRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "owner", password: "WrongPassword" },
      });
      expect(failRes.statusCode).toBe(401);
    }

    // 5th consecutive failure -> 429 lockout for 15 minutes
    const fifthFail = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "WrongPassword" },
    });
    expect(fifthFail.statusCode).toBe(429);
    expect(fifthFail.json().error.code).toBe("ACCOUNT_LOCKED");

    // Even correct password is rejected during lockout
    const duringLock = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "ValidPassword123!" },
    });
    expect(duringLock.statusCode).toBe(429);

    // Advance 15 minutes + 1 second -> login succeeds again
    currentTime = new Date(currentTime.getTime() + (15 * 60 + 1) * 1000);
    const afterLock = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "ValidPassword123!" },
    });
    expect(afterLock.statusCode).toBe(200);
  });

  it("persists auth data across DB reopen and applies migrations idempotently on existing Wave 0 DB", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "re-pbi001-"));
    const dbPath = path.join(tmpDir, "auth.sqlite");

    try {
      // Simulate existing Wave 0 DB (no auth tables yet)
      const wave0Conn = await createSqliteConnection(dbPath, 5000);
      await applyAuthMigrations(wave0Conn.client);
      await applyAuthMigrations(wave0Conn.client); // idempotent re-run
      wave0Conn.close();

      // Open app, create user, close
      const app1 = await createTestApp(dbPath);
      const setupRes = await app1.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "owner", password: "PersistPassword1!" },
      });
      expect(setupRes.statusCode).toBe(201);
      const cookie = extractSessionCookie(setupRes.headers["set-cookie"]);
      await app1.app.close();

      // Reopen app on same DB file -> user & session persist
      const app2 = await createTestApp(dbPath);
      const meRes = await app2.app.inject({
        method: "GET",
        url: "/api/v1/auth/me",
        headers: { cookie },
      });
      expect(meRes.statusCode).toBe(200);
      expect(meRes.json().data.user.username).toBe("owner");
      await app2.app.close();
    } finally {
      try {
        fs.rmSync(tmpDir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Known Windows @libsql/client file-handle limitation documented in Wave 0
      }
    }
  });
});

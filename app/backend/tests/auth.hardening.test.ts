import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { applyAuthMigrations } from "../src/core/db/migrate.js";
import {
  hashPassword,
  needsRehash,
  verifyPassword,
} from "../src/modules/auth/password.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-001 Authentication Hardening (R-01 through R-05)", () => {
  let currentTime = new Date("2026-12-17T09:00:00.000Z");
  let built: BuiltApp | undefined;

  async function makeApp(dbPath = ":memory:"): Promise<BuiltApp> {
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

  afterEach(async () => {
    currentTime = new Date("2026-12-17T09:00:00.000Z");
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  it("R-01: enforces single-user invariant under 2 and 6 concurrent setup requests", async () => {
    built = await makeApp();

    // Two concurrent setup requests with different usernames
    const [r1, r2] = await Promise.all([
      built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "alice", password: "Password123!" },
      }),
      built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "bob", password: "Password123!" },
      }),
    ]);

    const statuses = [r1.statusCode, r2.statusCode].sort();
    expect(statuses).toEqual([201, 409]);

    // Additional concurrent setup attempts all fail with 409
    const burst = await Promise.all(
      ["user3", "user4", "user5", "user6"].map((username) =>
        built!.app.inject({
          method: "POST",
          url: "/api/v1/auth/setup",
          payload: { username, password: "Password123!" },
        }),
      ),
    );
    expect(burst.every((r) => r.statusCode === 409)).toBe(true);

    // Exactly 1 account exists in DB
    const countRes = await built.dbConn.client.execute(
      "SELECT COUNT(*) AS cnt FROM user_accounts",
    );
    expect(Number(countRes.rows[0]?.cnt)).toBe(1);

    // Re-running migration on existing DB with 1 valid account succeeds safely
    await expect(
      applyAuthMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
  });

  it("R-02: atomically enforces 5-attempt lockout under concurrent failures and persists across reopen", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "re-r02-"));
    const dbPath = path.join(tmpDir, "lockout.sqlite");

    try {
      const app1 = await makeApp(dbPath);
      await app1.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "owner", password: "CorrectPassword1!" },
      });

      // 7 concurrent failed login requests -> must lock at 5th and reject remaining
      const results = await Promise.all(
        Array.from({ length: 7 }, () =>
          app1.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: "owner", password: "WrongPassword!" },
          }),
        ),
      );

      const lockedResponses = results.filter((r) => r.statusCode === 429);
      const invalidResponses = results.filter((r) => r.statusCode === 401);
      expect(lockedResponses.length).toBeGreaterThanOrEqual(3);
      expect(invalidResponses.length).toBe(4);

      // Close and reopen DB while locked -> lockout must persist
      await app1.app.close();
      const app2 = await makeApp(dbPath);

      const duringLock = await app2.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "owner", password: "CorrectPassword1!" },
      });
      expect(duringLock.statusCode).toBe(429);

      // Advance 15 minutes + 1s -> login succeeds
      currentTime = new Date(currentTime.getTime() + (15 * 60 + 1) * 1000);
      const afterLock = await app2.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "owner", password: "CorrectPassword1!" },
      });
      expect(afterLock.statusCode).toBe(200);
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
        // Known Windows @libsql/client file-handle limitation
      }
    }
  });

  it("R-03: verifies legacy N=16384 hashes and transparently rehashes to OWASP N=32768,r=8,p=3 on login", async () => {
    const legacyHash = await hashPassword("LegacyPass123!", {
      N: 16384,
      r: 8,
      p: 1,
    });
    expect(legacyHash.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(needsRehash(legacyHash)).toBe(true);
    expect(await verifyPassword("LegacyPass123!", legacyHash)).toBe(true);

    built = await makeApp();
    const nowIso = currentTime.toISOString();
    await built.dbConn.client.execute({
      sql: `INSERT INTO user_accounts (id, username, password_hash, failed_login_attempts, created_at, updated_at)
            VALUES (?, ?, ?, 0, ?, ?)`,
      args: ["legacy-user-id", "owner", legacyHash, nowIso, nowIso],
    });

    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "owner", password: "LegacyPass123!" },
    });
    expect(loginRes.statusCode).toBe(200);

    // Verify stored hash was upgraded to OWASP N=32768,r=8,p=3
    const row = await built.dbConn.client.execute(
      "SELECT password_hash FROM user_accounts WHERE id = 'legacy-user-id'",
    );
    const upgradedHash = String(row.rows[0]?.password_hash ?? "");
    expect(upgradedHash.startsWith("scrypt$32768$8$3$")).toBe(true);
    expect(needsRehash(upgradedHash)).toBe(false);
  });

  it("R-05: enforces single 127.0.0.1 CORS origin and safely handles malformed percent-encoded cookies", async () => {
    built = await makeApp();

    const allowedOrigin = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/status",
      headers: { origin: "http://127.0.0.1:5173" },
    });
    expect(allowedOrigin.statusCode).toBe(200);
    expect(allowedOrigin.headers["access-control-allow-origin"]).toBe(
      "http://127.0.0.1:5173",
    );
    expect(allowedOrigin.headers["access-control-allow-credentials"]).toBe(
      "true",
    );

    const disallowedOrigin = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/status",
      headers: { origin: "http://evil.example.com" },
    });
    expect(
      disallowedOrigin.headers["access-control-allow-origin"],
    ).toBeUndefined();

    // Malformed percent-encoded cookie must not crash with 500
    const badCookieStatus = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/status",
      headers: { cookie: "re_session=%E0%A4%A" },
    });
    expect(badCookieStatus.statusCode).toBe(200);
    expect(badCookieStatus.json().data.authenticated).toBe(false);

    const badCookieMe = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: "re_session=%E0%A4%A" },
    });
    expect(badCookieMe.statusCode).toBe(401);
  });

  it("Change-password transaction invalidates old session and activates new session", async () => {
    built = await makeApp();
    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "owner", password: "OldPassword123!" },
    });
    const oldCookie = extractCookie(setupRes.headers["set-cookie"]);

    // Wrong current password fails and keeps old session valid
    const badChange = await built.app.inject({
      method: "PUT",
      url: "/api/v1/auth/password",
      headers: { cookie: oldCookie },
      payload: {
        currentPassword: "WrongOldPassword",
        newPassword: "NewPassword456!",
      },
    });
    expect(badChange.statusCode).toBe(401);

    // Valid password change invalidates old session and returns new session cookie
    const okChange = await built.app.inject({
      method: "PUT",
      url: "/api/v1/auth/password",
      headers: { cookie: oldCookie },
      payload: {
        currentPassword: "OldPassword123!",
        newPassword: "NewPassword456!",
      },
    });
    expect(okChange.statusCode).toBe(200);
    const newCookie = extractCookie(okChange.headers["set-cookie"]);

    const oldSessionCheck = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: oldCookie },
    });
    expect(oldSessionCheck.statusCode).toBe(401);

    const newSessionCheck = await built.app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: newCookie },
    });
    expect(newSessionCheck.statusCode).toBe(200);
  });
});

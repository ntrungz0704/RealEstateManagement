import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { applyAuthMigrations } from "../src/core/db/migrate.js";
import { createSqliteConnection } from "../src/core/db/sqlite.js";
import {
  CURRENT_SCRYPT_PARAMS,
  hashPassword,
  needsRehash,
  parseAndValidateStoredHash,
  verifyPassword,
} from "../src/modules/auth/password.js";

describe("PBI-001 Final Security Remediation (R1, R2, R3 & Migration Safety)", () => {
  let currentTime = new Date("2026-12-17T10:00:00.000Z");
  let built: BuiltApp | undefined;

  async function makeApp(
    options: {
      dbPath?: string;
      authCryptoDeps?: Parameters<typeof buildApp>[0]["authCryptoDeps"];
    } = {},
  ): Promise<BuiltApp> {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: options.dbPath ?? ":memory:",
      SESSION_TIMEOUT_HOURS: "24",
      LOGIN_MAX_ATTEMPTS: "5",
      LOGIN_LOCKOUT_MINUTES: "15",
    });
    return buildApp({
      env,
      logger: false,
      clock: () => new Date(currentTime.getTime()),
      authCryptoDeps: options.authCryptoDeps,
    });
  }

  afterEach(async () => {
    currentTime = new Date("2026-12-17T10:00:00.000Z");
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  describe("R3.1 — R-04 Timing Equalization (Cold-start, Legacy & Current Hash)", () => {
    it("Test A, B, C, E: cold-start unknown username does not generate a new hash, uses storedHash, creates no session, and returns identical 401", async () => {
      const verifySpy = vi.fn(verifyPassword);
      const hashSpy = vi.fn(hashPassword);

      built = await makeApp({
        authCryptoDeps: {
          verifyPassword: verifySpy,
          hashPassword: hashSpy,
        },
      });

      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "realowner", password: "ValidPassword123!" },
      });

      const storedRow = await built.dbConn.client.execute(
        "SELECT password_hash FROM user_accounts WHERE username = 'realowner'",
      );
      const storedHash = String(storedRow.rows[0]?.password_hash ?? "");

      verifySpy.mockClear();
      hashSpy.mockClear();

      // Test A & C: Cold-start unknown username -> 0 hashPassword calls, 1 verifyPassword against storedHash
      const unknownUserRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "unknown-user", password: "ValidPassword123!" },
      });
      expect(unknownUserRes.statusCode).toBe(401);
      expect(unknownUserRes.headers["set-cookie"]).toBeUndefined();
      expect(hashSpy).not.toHaveBeenCalled();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith("ValidPassword123!", storedHash);

      // Confirm only the 1 setup session exists (no session created for unknown user)
      const sessionCount = await built.dbConn.client.execute(
        "SELECT COUNT(*) AS cnt FROM auth_sessions",
      );
      expect(Number(sessionCount.rows[0]?.cnt)).toBe(1);

      verifySpy.mockClear();
      hashSpy.mockClear();

      // Test B & E: Existing username with incorrect password -> identical verifyPassword call & 401 response
      const wrongPassRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "realowner", password: "WrongPassword999!" },
      });
      expect(wrongPassRes.statusCode).toBe(401);
      expect(hashSpy).not.toHaveBeenCalled();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith("WrongPassword999!", storedHash);
      expect(unknownUserRes.json()).toEqual(wrongPassRes.json());
    });

    it("Test D: legacy hash (N=16384,r=8,p=1) uses identical storedHash verification path for both unknown and known usernames", async () => {
      const legacyHash = await hashPassword("LegacyPassword123!", {
        N: 16384,
        r: 8,
        p: 1,
      });
      const verifySpy = vi.fn(verifyPassword);
      const hashSpy = vi.fn(hashPassword);

      built = await makeApp({
        authCryptoDeps: {
          verifyPassword: verifySpy,
          hashPassword: hashSpy,
        },
      });

      const nowIso = currentTime.toISOString();
      await built.dbConn.client.execute({
        sql: `INSERT INTO user_accounts (id, username, password_hash, failed_login_attempts, created_at, updated_at)
              VALUES (?, ?, ?, 0, ?, ?)`,
        args: ["legacy-r04-id", "legacyowner", legacyHash, nowIso, nowIso],
      });

      // Unknown username against legacy account
      const unknownRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "nonexistent", password: "LegacyPassword123!" },
      });
      expect(unknownRes.statusCode).toBe(401);
      expect(hashSpy).not.toHaveBeenCalled();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith("LegacyPassword123!", legacyHash);

      verifySpy.mockClear();

      // Existing username with wrong password against legacy account
      const wrongPassRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "legacyowner", password: "WrongPassword!" },
      });
      expect(wrongPassRes.statusCode).toBe(401);
      expect(hashSpy).not.toHaveBeenCalled();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith("WrongPassword!", legacyHash);
      expect(unknownRes.json()).toEqual(wrongPassRes.json());
    });
  });

  describe("R3.2 — Mixed concurrent lockout tests", () => {
    it("Case A: concurrent invalid requests cap failed_login_attempts at 5 and never over-increment after lock", async () => {
      built = await makeApp();
      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "owner", password: "ValidPassword123!" },
      });

      const responses = await Promise.all(
        Array.from({ length: 8 }, () =>
          built!.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: "owner", password: "WrongPassword!" },
          }),
        ),
      );

      const count401 = responses.filter((r) => r.statusCode === 401).length;
      const count429 = responses.filter((r) => r.statusCode === 429).length;
      expect(count401).toBe(4);
      expect(count429).toBe(4);

      // Verify counter stopped at exact 5 and locked_until is set to now + 15 minutes
      const row = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until FROM user_accounts WHERE username = 'owner'",
      );
      expect(Number(row.rows[0]?.failed_login_attempts)).toBe(5);
      const expectedLockUntil = new Date(
        currentTime.getTime() + 15 * 60 * 1000,
      ).toISOString();
      expect(String(row.rows[0]?.locked_until)).toBe(expectedLockUntil);
    });

    it("Case B: mixed concurrent valid & invalid requests maintain strict lockout invariants", async () => {
      built = await makeApp();
      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "owner", password: "ValidPassword123!" },
      });

      // Bring failure count to 4 first
      for (let i = 0; i < 4; i++) {
        const res = await built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "owner", password: "WrongPassword!" },
        });
        expect(res.statusCode).toBe(401);
      }

      // Fire mixed valid and invalid requests concurrently without assuming execution order
      const mixed = await Promise.all([
        built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "owner", password: "WrongPassword!" },
        }),
        built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "owner", password: "ValidPassword123!" },
        }),
        built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "owner", password: "WrongPassword!" },
        }),
        built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "owner", password: "ValidPassword123!" },
        }),
      ]);

      // Every response must be a valid auth status (200, 401, or 429 — never 500)
      for (const r of mixed) {
        expect([200, 401, 429]).toContain(r.statusCode);
      }

      // Check DB consistency: if locked_until is set, subsequent valid credentials MUST be rejected (429)
      const stateRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until FROM user_accounts WHERE username = 'owner'",
      );
      const lockedUntil = stateRow.rows[0]?.locked_until;
      const attempts = Number(stateRow.rows[0]?.failed_login_attempts);

      if (lockedUntil !== null) {
        expect(attempts).toBe(5);
        // Fire another concurrent batch of valid + invalid requests while locked
        const whileLocked = await Promise.all([
          built.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: "owner", password: "ValidPassword123!" },
          }),
          built.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: "owner", password: "WrongPassword!" },
          }),
          built.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: "owner", password: "ValidPassword123!" },
          }),
        ]);
        expect(whileLocked.every((r) => r.statusCode === 429)).toBe(true);

        // Lockout must not be cleared or over-incremented by mixed requests during lockout
        const afterLockedBatch = await built.dbConn.client.execute(
          "SELECT failed_login_attempts, locked_until FROM user_accounts WHERE username = 'owner'",
        );
        expect(Number(afterLockedBatch.rows[0]?.failed_login_attempts)).toBe(5);
        expect(afterLockedBatch.rows[0]?.locked_until).toBe(lockedUntil);
      } else {
        // Valid request won before lockout -> attempts must be < 5
        expect(attempts).toBeLessThan(5);
      }
    });
  });

  describe("R3.3 — Strict hash validation, bounds, controlled failure & compatibility", () => {
    const validSalt = "a".repeat(32);
    const validDerived = "b".repeat(128);

    it("rejects malformed and out-of-bounds hashes BEFORE invoking scrypt", async () => {
      const spyDerive = vi.fn();

      const invalidHashes = [
        "",
        "not-a-hash",
        `bcrypt$32768$8$3$${validSalt}$${validDerived}`, // wrong prefix
        `scrypt$32768$8$3$${validSalt}`, // missing field
        `scrypt$32768$8$3$${validSalt}$${validDerived}$extra`, // extra field
        `scrypt$30000$8$3$${validSalt}$${validDerived}`, // N not power of 2
        `scrypt$8192$8$3$${validSalt}$${validDerived}`, // N below minN
        `scrypt$131072$8$1$${validSalt}$${validDerived}`, // N above maxN (128 MiB exceeds 64 MiB cap)
        `scrypt$1048576$8$1$${validSalt}$${validDerived}`, // huge N DoS
        `scrypt$32768$0$3$${validSalt}$${validDerived}`, // r = 0
        `scrypt$32768$32$1$${validSalt}$${validDerived}`, // r > maxR
        `scrypt$32768$8$0$${validSalt}$${validDerived}`, // p = 0
        `scrypt$32768$8$10$${validSalt}$${validDerived}`, // p > maxP
        `scrypt$65536$16$1$${validSalt}$${validDerived}`, // 128 * N * r > 64 MiB
        `scrypt$65536$8$4$${validSalt}$${validDerived}`, // N * r * p > maxWorkFactor
        `scrypt$32768.5$8$3$${validSalt}$${validDerived}`, // float N
        `scrypt$-32768$8$3$${validSalt}$${validDerived}`, // negative N
        `scrypt$32768$8$3$${"z".repeat(32)}$${validDerived}`, // non-hex salt
        `scrypt$32768$8$3$${validSalt}$${"g".repeat(128)}`, // non-hex derived hash
        `scrypt$32768$8$3$${"a".repeat(16)}$${validDerived}`, // wrong salt length
        `scrypt$32768$8$3$${validSalt}$${"b".repeat(64)}`, // wrong derived hash length
      ];

      for (const badHash of invalidHashes) {
        expect(parseAndValidateStoredHash(badHash)).toBeNull();
        expect(
          await verifyPassword("AnyPassword123!", badHash, spyDerive),
        ).toBe(false);
      }

      expect(spyDerive).not.toHaveBeenCalled();
    });

    it("handles scrypt runtime error gracefully as controlled failure without 500, overwrite, or account deletion", async () => {
      const failingDerive = vi
        .fn()
        .mockRejectedValue(new Error("simulated scrypt OOM"));
      const validHash = await hashPassword("Password123!");

      expect(
        await verifyPassword("Password123!", validHash, failingDerive),
      ).toBe(false);
      expect(failingDerive).toHaveBeenCalledTimes(1);

      // Corrupted stored hash in DB must result in 401 (never 500) and remain untouched
      built = await makeApp();
      const corruptedHash = "scrypt$1048576$8$99$invalid$hash";
      const nowIso = currentTime.toISOString();
      await built.dbConn.client.execute({
        sql: `INSERT INTO user_accounts (id, username, password_hash, failed_login_attempts, created_at, updated_at)
              VALUES (?, ?, ?, 0, ?, ?)`,
        args: ["corrupt-id", "owner", corruptedHash, nowIso, nowIso],
      });

      const res = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "owner", password: "Password123!" },
      });
      expect(res.statusCode).toBe(401);
      expect(JSON.stringify(res.json())).not.toContain(corruptedHash);

      // Corrupted hash must NOT be overwritten and account must NOT be deleted
      const row = await built.dbConn.client.execute(
        "SELECT id, password_hash FROM user_accounts WHERE id = 'corrupt-id'",
      );
      expect(row.rows.length).toBe(1);
      expect(row.rows[0]?.password_hash).toBe(corruptedHash);
    });

    it("verifies current OWASP N=32768,r=8,p=3 and interim N=32768,r=8,p=2 hashes accurately", async () => {
      const currentHash = await hashPassword("OwaspPass123!");
      expect(
        currentHash.startsWith(
          `scrypt$${CURRENT_SCRYPT_PARAMS.N}$${CURRENT_SCRYPT_PARAMS.r}$${CURRENT_SCRYPT_PARAMS.p}$`,
        ),
      ).toBe(true);
      expect(needsRehash(currentHash)).toBe(false);
      expect(await verifyPassword("OwaspPass123!", currentHash)).toBe(true);
      expect(await verifyPassword("WrongPass!", currentHash)).toBe(false);

      const interimHash = await hashPassword("InterimPass123!", {
        N: 32768,
        r: 8,
        p: 2,
      });
      expect(needsRehash(interimHash)).toBe(true);
      expect(await verifyPassword("InterimPass123!", interimHash)).toBe(true);
    });
  });

  describe("Migration Safety — Multiple accounts edge case", () => {
    it("aborts migration explicitly without deleting any row if pre-existing DB contains >1 user_accounts", async () => {
      const conn = await createSqliteConnection(":memory:", 5000);
      try {
        await conn.client.execute(`
          CREATE TABLE user_accounts (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            failed_login_attempts INTEGER NOT NULL DEFAULT 0,
            locked_until TEXT,
            last_login_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `);
        const nowIso = currentTime.toISOString();
        await conn.client.execute({
          sql: `INSERT INTO user_accounts (id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
          args: ["u1", "alice", "hash1", nowIso, nowIso],
        });
        await conn.client.execute({
          sql: `INSERT INTO user_accounts (id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
          args: ["u2", "bob", "hash2", nowIso, nowIso],
        });

        await expect(applyAuthMigrations(conn.client)).rejects.toThrow(
          /Migration aborted: user_accounts contains 2 rows/,
        );

        // Verify ZERO data loss (both rows preserved)
        const countRes = await conn.client.execute(
          "SELECT COUNT(*) AS cnt FROM user_accounts",
        );
        expect(Number(countRes.rows[0]?.cnt)).toBe(2);
      } finally {
        conn.close();
      }
    });
  });

  describe("R-04 Account-State Isolation (Unknown Username)", () => {
    it("Test A & B: unknown username with wrong or correct password verifies storedHash, creates no session, and never mutates account state", async () => {
      const verifySpy = vi.fn(verifyPassword);
      built = await makeApp({ authCryptoDeps: { verifyPassword: verifySpy } });

      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "realowner", password: "ValidPassword123!" },
      });

      const beforeRow = await built.dbConn.client.execute(
        "SELECT password_hash, failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      const snapshot = {
        passwordHash: String(beforeRow.rows[0]?.password_hash ?? ""),
        failedLoginAttempts: Number(
          beforeRow.rows[0]?.failed_login_attempts ?? -1,
        ),
        lockedUntil: beforeRow.rows[0]?.locked_until ?? null,
        updatedAt: String(beforeRow.rows[0]?.updated_at ?? ""),
      };

      // Advance clock so any DB write would change updated_at
      currentTime = new Date(currentTime.getTime() + 60 * 1000);
      verifySpy.mockClear();

      // Test A: Unknown username + incorrect password
      const resWrongPw = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "unknown-a", password: "WrongPassword!" },
      });
      expect(resWrongPw.statusCode).toBe(401);
      expect(resWrongPw.headers["set-cookie"]).toBeUndefined();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith(
        "WrongPassword!",
        snapshot.passwordHash,
      );

      // Test B: Unknown username + actual account password
      verifySpy.mockClear();
      const resCorrectPw = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "unknown-b", password: "ValidPassword123!" },
      });
      expect(resCorrectPw.statusCode).toBe(401);
      expect(resCorrectPw.headers["set-cookie"]).toBeUndefined();
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy).toHaveBeenCalledWith(
        "ValidPassword123!",
        snapshot.passwordHash,
      );

      // Confirm all account-state fields remain completely unchanged
      const afterRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      expect(Number(afterRow.rows[0]?.failed_login_attempts)).toBe(
        snapshot.failedLoginAttempts,
      );
      expect(afterRow.rows[0]?.locked_until ?? null).toBe(snapshot.lockedUntil);
      expect(String(afterRow.rows[0]?.updated_at)).toBe(snapshot.updatedAt);

      // Confirm only the 1 setup session exists
      const sessionCount = await built.dbConn.client.execute(
        "SELECT COUNT(*) AS cnt FROM auth_sessions",
      );
      expect(Number(sessionCount.rows[0]?.cnt)).toBe(1);
    });

    it("Test C & D: known username increments counter/locks, and unknown username does not alter an already locked account", async () => {
      built = await makeApp();
      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "realowner", password: "ValidPassword123!" },
      });

      // 5 known-username failures -> triggers 15m lockout
      for (let i = 0; i < 4; i++) {
        const r = await built.app.inject({
          method: "POST",
          url: "/api/v1/auth/login",
          payload: { username: "realowner", password: "Wrong!" },
        });
        expect(r.statusCode).toBe(401);
      }
      const lockRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "realowner", password: "Wrong!" },
      });
      expect(lockRes.statusCode).toBe(429);

      const lockedRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      const lockedSnapshot = {
        attempts: Number(lockedRow.rows[0]?.failed_login_attempts),
        lockedUntil: String(lockedRow.rows[0]?.locked_until),
        updatedAt: String(lockedRow.rows[0]?.updated_at),
      };
      expect(lockedSnapshot.attempts).toBe(5);

      // Advance 5 minutes while locked and send unknown-username request -> must return 401 (not 429)
      currentTime = new Date(currentTime.getTime() + 5 * 60 * 1000);
      const unknownWhileLocked = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "attacker", password: "Wrong!" },
      });
      expect(unknownWhileLocked.statusCode).toBe(401);

      // Lockout state must not be extended or modified
      const afterLockedRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      expect(Number(afterLockedRow.rows[0]?.failed_login_attempts)).toBe(
        lockedSnapshot.attempts,
      );
      expect(String(afterLockedRow.rows[0]?.locked_until)).toBe(
        lockedSnapshot.lockedUntil,
      );
      expect(String(afterLockedRow.rows[0]?.updated_at)).toBe(
        lockedSnapshot.updatedAt,
      );

      // Advance past 15m (expired lockout) -> unknown username STILL returns 401 and does NOT clear expired lockout
      currentTime = new Date(currentTime.getTime() + 11 * 60 * 1000);
      const unknownExpired = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "attacker", password: "ValidPassword123!" },
      });
      expect(unknownExpired.statusCode).toBe(401);
      expect(unknownExpired.headers["set-cookie"]).toBeUndefined();

      const afterExpiredUnknown = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      expect(Number(afterExpiredUnknown.rows[0]?.failed_login_attempts)).toBe(
        lockedSnapshot.attempts,
      );
      expect(String(afterExpiredUnknown.rows[0]?.locked_until)).toBe(
        lockedSnapshot.lockedUntil,
      );
      expect(String(afterExpiredUnknown.rows[0]?.updated_at)).toBe(
        lockedSnapshot.updatedAt,
      );

      // Known username after expired lockout -> clears lockout and succeeds
      const knownAfterExpiry = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "realowner", password: "ValidPassword123!" },
      });
      expect(knownAfterExpiry.statusCode).toBe(200);
      expect(knownAfterExpiry.headers["set-cookie"]).toBeDefined();
    });

    it("Test E: concurrent unknown-username requests never mutate account state", async () => {
      built = await makeApp();
      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "realowner", password: "ValidPassword123!" },
      });

      const beforeRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );

      currentTime = new Date(currentTime.getTime() + 30 * 1000);
      const burst = await Promise.all(
        ["u1", "u2", "u3", "u4", "u5", "u6"].map((u) =>
          built!.app.inject({
            method: "POST",
            url: "/api/v1/auth/login",
            payload: { username: u, password: "ValidPassword123!" },
          }),
        ),
      );
      expect(burst.every((r) => r.statusCode === 401)).toBe(true);

      const afterRow = await built.dbConn.client.execute(
        "SELECT failed_login_attempts, locked_until, updated_at FROM user_accounts WHERE username = 'realowner'",
      );
      expect(Number(afterRow.rows[0]?.failed_login_attempts)).toBe(
        Number(beforeRow.rows[0]?.failed_login_attempts),
      );
      expect(afterRow.rows[0]?.locked_until ?? null).toBe(
        beforeRow.rows[0]?.locked_until ?? null,
      );
      expect(String(afterRow.rows[0]?.updated_at)).toBe(
        String(beforeRow.rows[0]?.updated_at),
      );
    });
  });
});

import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "backup-routes-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore Windows SQLite lock on temp dir cleanup
      }
    }
  }
});

describe("WP-09 Backup/Restore HTTP API & Fail-Closed", () => {
  it("enforces 401 when unauthenticated and supports list, create, export, restore, and fail-closed gating", async () => {
    const dataDir = createTempDir();
    mkdirSync(join(dataDir, "media"), { recursive: true });
    const { app } = await buildApp({
      env: {
        NODE_ENV: "test",
        DATA_DIR: dataDir,
        DATABASE_PATH: join(dataDir, "app.sqlite"),
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        PORT: 3001,
        HOST: "127.0.0.1",
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
    });

    try {
      const unauth = await app.inject({ method: "GET", url: "/api/v1/backups" });
      expect(unauth.statusCode).toBe(401);

      await app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "admin", password: "Password123!" },
      });
      const loginRes = await app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "admin", password: "Password123!" },
      });
      const cookie = loginRes.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      // Empty list
      const emptyRes = await app.inject({
        method: "GET",
        url: "/api/v1/backups",
        headers: { cookie },
      });
      expect(emptyRes.statusCode).toBe(200);
      expect(emptyRes.json()).toEqual({ items: [] });

      // Create manual backup
      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups",
        headers: { cookie },
      });
      expect(createRes.statusCode).toBe(201);
      const backupId = createRes.json().backup.id as string;
      expect(createRes.json().backup.validationStatus).toBe("VALID");

      // Export ZIP
      const exportRes = await app.inject({
        method: "GET",
        url: `/api/v1/backups/${backupId}/export`,
        headers: { cookie },
      });
      expect(exportRes.statusCode).toBe(200);
      expect(exportRes.headers["content-type"]).toContain("application/zip");

      // Prepare restore -> restartRequired: true + fail-closed 503 on business routes
      const restoreRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(restoreRes.statusCode).toBe(200);
      expect(restoreRes.json().restartRequired).toBe(true);

      const statusRes = await app.inject({
        method: "GET",
        url: "/api/v1/backups/recovery-status",
        headers: { cookie },
      });
      expect(statusRes.statusCode).toBe(200);
      expect(statusRes.json().status).toBe("RESTART_REQUIRED");

      const blockedRes = await app.inject({
        method: "GET",
        url: "/api/v1/shortlist",
        headers: { cookie },
      });
      expect(blockedRes.statusCode).toBe(503);
      expect(blockedRes.json().error.code).toBe("RESTORE_PENDING");
    } finally {
      await app.close();
    }
  });
});
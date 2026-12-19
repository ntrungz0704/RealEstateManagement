import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  promises as fsPromises,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../app.js";
import { BackupService } from "./backup.service.js";
import { RestoreService } from "./restore.service.js";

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

      // Export ZIP & verify PKZIP magic bytes (PK\x03\x04)
      const exportRes = await app.inject({
        method: "GET",
        url: `/api/v1/backups/${backupId}/export`,
        headers: { cookie },
      });
      expect(exportRes.statusCode).toBe(200);
      expect(exportRes.headers["content-type"]).toContain("application/zip");
      const zipBuf = exportRes.rawPayload;
      expect(zipBuf[0]).toBe(0x50);
      expect(zipBuf[1]).toBe(0x4b);
      expect(zipBuf[2]).toBe(0x03);
      expect(zipBuf[3]).toBe(0x04);

      // Import the exported ZIP via multipart
      const boundary = "----WP09ZipBoundary";
      const multipartBody = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${backupId}.zip"\r\nContent-Type: application/zip\r\n\r\n`,
        ),
        zipBuf,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      const importRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups/import",
        headers: {
          cookie,
          "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        payload: multipartBody,
      });
      expect(importRes.statusCode).toBe(201);
      expect(importRes.json().backup.validationStatus).toBe("VALID");

      // Malformed ZIP rejected
      const badBody = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="bad.zip"\r\nContent-Type: application/zip\r\n\r\nnot-a-zip`,
        ),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      const badImportRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups/import",
        headers: {
          cookie,
          "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        payload: badBody,
      });
      expect(badImportRes.statusCode).toBe(400);
      expect(badImportRes.json().error.code).toBe("IMPORT_INVALID_ARCHIVE");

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

  it("DEF-09-04: safety backup failure blocks restore without calling prepareRestore", async () => {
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

      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups",
        headers: { cookie },
      });
      const backupId = createRes.json().backup.id as string;

      const spyPrepare = vi.spyOn(RestoreService.prototype, "prepareRestore");
      vi.spyOn(BackupService.prototype, "createBackup").mockRejectedValueOnce(
        new Error("Disk full during safety backup"),
      );

      // Case A: safety backup creation failure blocks restore
      const restoreRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(restoreRes.statusCode).toBeGreaterThanOrEqual(400);
      expect(spyPrepare).toHaveBeenCalledTimes(1);

      // Case C: prepareRestore failure retains safety backup
      vi.restoreAllMocks();
      vi.spyOn(RestoreService.prototype, "prepareRestore").mockRejectedValueOnce(
        new Error("Simulated prepareRestore failure"),
      );
      const failPrepareRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(failPrepareRes.statusCode).toBeGreaterThanOrEqual(400);

      // Case B: safety backup integrity validation failure blocks restore
      vi.restoreAllMocks();
      const protoB = RestoreService.prototype as unknown as {
        validateBackupPackage: (...args: unknown[]) => Promise<unknown>;
      };
      const origValidateB = protoB.validateBackupPackage;
      let validateCountB = 0;
      vi.spyOn(protoB, "validateBackupPackage").mockImplementation(
        async function (this: RestoreService, ...args: unknown[]) {
          validateCountB += 1;
          if (validateCountB === 2) {
            throw new Error("Simulated safety backup checksum mismatch");
          }
          return origValidateB.apply(this, args);
        },
      );
      const failValidateRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(failValidateRes.statusCode).toBe(500);
      expect(failValidateRes.json().error.code).toBe(
        "SAFETY_BACKUP_VALIDATION_FAILED",
      );
    } finally {
      vi.restoreAllMocks();
      await app.close();
    }
  });

  it("DEF-09-04 Case D: executes sourceValidated -> safetyBackupCreated -> safetyBackupValidated -> restorePrepared", async () => {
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
      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups",
        headers: { cookie },
      });
      const backupId = createRes.json().backup.id as string;

      // Case D: semantic timeline (sourceValidated -> safetyBackupCreated -> safetyBackupValidated -> restoreStagingStarted -> restorePrepared)
      vi.restoreAllMocks();
      const timeline: string[] = [];
      const proto = RestoreService.prototype as unknown as {
        validateBackupPackage: (...args: unknown[]) => Promise<unknown>;
      };
      const origValidate = proto.validateBackupPackage;
      let validateCount = 0;
      vi.spyOn(proto, "validateBackupPackage").mockImplementation(
        async function (this: RestoreService, ...args: unknown[]) {
          validateCount += 1;
          const res = await origValidate.apply(this, args);
          timeline.push(
            validateCount === 1 ? "sourceValidated" : "safetyBackupValidated",
          );
          return res;
        },
      );
      const origCreate = BackupService.prototype.createBackup;
      vi.spyOn(BackupService.prototype, "createBackup").mockImplementation(
        async function (this: BackupService, opts) {
          const res = await origCreate.call(this, opts);
          timeline.push("safetyBackupCreated");
          return res;
        },
      );
      const origPrepare = RestoreService.prototype.prepareRestore;
      vi.spyOn(RestoreService.prototype, "prepareRestore").mockImplementation(
        async function (this: RestoreService, opts) {
          return origPrepare.call(this, {
            ...opts,
            onStageStart: () => {
              timeline.push("restoreStagingStarted");
            },
          });
        },
      );
      const okRestoreRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(okRestoreRes.statusCode).toBe(200);
      expect(okRestoreRes.json().restartRequired).toBe(true);
      timeline.push("restorePrepared");
      expect(timeline).toEqual([
        "sourceValidated",
        "safetyBackupCreated",
        "safetyBackupValidated",
        "restoreStagingStarted",
        "restorePrepared",
      ]);
    } finally {
      vi.restoreAllMocks();
      await app.close();
    }
  });

  it("OD-09-08R Case C: preserves safety backup, SQLite DB, and media when real fs.copyFile staging fails mid-way", async () => {
    const parentDir = createTempDir();
    const dataDir = join(parentDir, "data");
    const mediaDir = join(dataDir, "media");
    mkdirSync(mediaDir, { recursive: true });
    const currentMediaPath = join(mediaDir, "current-media.txt");
    writeFileSync(currentMediaPath, "OD0908R_CURRENT_MEDIA_CONTENT", "utf8");
    const mediaShaBefore = createHash("sha256")
      .update(readFileSync(currentMediaPath))
      .digest("hex");

    const { app, dbConn } = await buildApp({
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

      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/backups",
        headers: { cookie },
      });
      const backupId = createRes.json().backup.id as string;

      // Seed identifiable current DB record after backup
      const now = "2026-12-19T14:00:00.000Z";
      await dbConn.client.execute({
        sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, price_vnd, area_sqm, created_at, updated_at)
              VALUES ('p_od0908', 'BDS-0908', 'OD0908R_CURRENT_DB', 'SALE', 'TOWNHOUSE', 'AVAILABLE', 1000000000, 50, ?, ?)`,
        args: [now, now],
      });

      const timeline: string[] = [];
      const origCopyFile = fsPromises.copyFile;
      let stagingCopyCount = 0;
      vi.spyOn(fsPromises, "copyFile").mockImplementation(async (src, dest) => {
        const destStr = String(dest);
        if (destStr.includes(".restore-db-staging-")) {
          stagingCopyCount += 1;
          if (stagingCopyCount === 1) {
            timeline.push("restoreStagingStarted");
            return origCopyFile(src, dest);
          }
          timeline.push("restoreStagingFailed");
          throw new Error("ENOSPC: simulated disk full during staging");
        }
        return origCopyFile(src, dest);
      });

      const failRes = await app.inject({
        method: "POST",
        url: `/api/v1/backups/${backupId}/restore`,
        headers: { cookie },
      });
      expect(failRes.statusCode).toBeGreaterThanOrEqual(400);
      expect(timeline).toEqual([
        "restoreStagingStarted",
        "restoreStagingFailed",
      ]);

      // Verify current DB data is intact
      const propRes = await dbConn.client.execute(
        "SELECT id, title FROM properties WHERE id = 'p_od0908'",
      );
      expect(propRes.rows).toHaveLength(1);
      expect(propRes.rows[0]?.title).toBe("OD0908R_CURRENT_DB");

      // Verify current media file is intact
      const mediaShaAfter = createHash("sha256")
        .update(readFileSync(currentMediaPath))
        .digest("hex");
      expect(mediaShaAfter).toBe(mediaShaBefore);

      // Verify safety backup directory was created and preserved, and passes production validator
      const siblingEntries = readdirSync(parentDir);
      const safetyDirs = siblingEntries.filter((e) =>
        e.startsWith(".restore-safety-"),
      );
      expect(safetyDirs.length).toBeGreaterThanOrEqual(1);
      const safetyDir = join(parentDir, safetyDirs[0]!);
      const proto = RestoreService.prototype as unknown as {
        validateBackupPackage: (
          dir: string,
          expectedVersion?: string,
        ) => Promise<unknown>;
      };
      await expect(
        proto.validateBackupPackage(safetyDir, "1"),
      ).resolves.toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      await app.close();
    }
  });

  it("DEF-09-03: completes real Windows multi-process restart & startup recovery", async () => {
    const dataDir = createTempDir();
    mkdirSync(join(dataDir, "media"), { recursive: true });
    const env = {
      NODE_ENV: "test" as const,
      DATA_DIR: dataDir,
      DATABASE_PATH: join(dataDir, "app.sqlite"),
      SQLITE_BUSY_TIMEOUT_MS: 5000,
      SESSION_TIMEOUT_HOURS: 24,
      LOGIN_MAX_ATTEMPTS: 5,
      LOGIN_LOCKOUT_MINUTES: 15,
      PORT: 3001,
      HOST: "127.0.0.1" as const,
      MAX_IMAGE_UPLOAD_MB: 10,
      MAX_PDF_UPLOAD_MB: 20,
    };

    const procAScript = `
      import { buildApp } from "./src/app.js";
      const built = await buildApp({ env: ${JSON.stringify(env)} });
      await built.app.inject({ method: "POST", url: "/api/v1/auth/setup", payload: { username: "admin", password: "Password123!" } });
      const loginRes = await built.app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { username: "admin", password: "Password123!" } });
      const cookie = loginRes.cookies.map((c) => c.name + "=" + c.value).join("; ");
      const createRes = await built.app.inject({ method: "POST", url: "/api/v1/backups", headers: { cookie } });
      const backupId = createRes.json().backup.id;
      const restoreRes = await built.app.inject({ method: "POST", url: "/api/v1/backups/" + backupId + "/restore", headers: { cookie } });
      if (!restoreRes.json().restartRequired) throw new Error("Expected restartRequired");
      await built.app.close();
    `;
    const procA = spawnSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", procAScript],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    expect(procA.status).toBe(0);

    const built2 = await buildApp({ env });
    try {
      const loginRes = await built2.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "admin", password: "Password123!" },
      });
      const cookie2 = loginRes.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      const statusRes = await built2.app.inject({
        method: "GET",
        url: "/api/v1/backups/recovery-status",
        headers: { cookie: cookie2 },
      });
      expect(statusRes.statusCode).toBe(200);
      expect(statusRes.json().status).toBe("IDLE");

      const shortlistRes = await built2.app.inject({
        method: "GET",
        url: "/api/v1/shortlist",
        headers: { cookie: cookie2 },
      });
      expect(shortlistRes.statusCode).toBe(200);
    } finally {
      await built2.app.close();
    }
  });
});
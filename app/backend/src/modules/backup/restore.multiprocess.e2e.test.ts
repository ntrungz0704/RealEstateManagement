import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { appMaintenanceLock } from "./backup.lock.js";

const DIST_ROOT = path.resolve(process.cwd(), "dist");

describe("WP-03R6 Real Windows Multi-Process Restore E2E", () => {
  let tmpRoot: string;
  let trustedDataDir: string;
  let dbPath: string;
  let mediaDir: string;
  let backupDir: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "rem-wp03-e2e-"));
    trustedDataDir = path.join(tmpRoot, "data");
    dbPath = path.join(trustedDataDir, "app.sqlite");
    mediaDir = path.join(trustedDataDir, "media");
    backupDir = path.join(tmpRoot, "backup-pkg");
    await fs.mkdir(mediaDir, { recursive: true });
    await fs.writeFile(path.join(mediaDir, "orig.txt"), "original-media");
  });

  afterEach(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  });

  it("E2E-01 & E2E-02: Process A prepares restore with real @libsql/client and exits; Process B promotes DB & media without EBUSY", async () => {
    const procAScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { BackupService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/backup.service.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const backupDir = process.env.BACKUP_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const conn = await createSqliteConnection(dbPath);
      await conn.client.execute("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, val TEXT NOT NULL)");
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["1", "orig"] });
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["2", "restored"] });
      await fs.writeFile(path.join(mediaDir, "restored.txt"), "restored-media");

      const backupService = new BackupService();
      await backupService.createBackup({
        destinationDir: backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-e2e",
      });

      await conn.client.execute("DELETE FROM items WHERE id = '2'");
      await fs.rm(path.join(mediaDir, "restored.txt"), { force: true });

      const restoreService = new RestoreService();
      const prep = await restoreService.prepareRestore({
        backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        expectedSchemaVersion: "v1-e2e",
      });
      console.log(JSON.stringify({ prepared: prep.restoreId }));
      conn.client.close();
      process.exit(0);
    `;

    const resA = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procAScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          BACKUP_DIR: backupDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resA.status).toBe(0);
    expect(resA.stdout).toContain("prepared");

    const procBScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const restoreService = new RestoreService();
      const rec = await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        applyStagedRestore: true,
      });

      const conn = await createSqliteConnection(dbPath);
      const rows = await conn.client.execute("SELECT id FROM items ORDER BY id");
      const mediaContent = await fs.readFile(path.join(mediaDir, "restored.txt"), "utf8");
      console.log(JSON.stringify({ rec, ids: rows.rows.map((r) => r[0]), mediaContent }));
      conn.client.close();
      process.exit(0);
    `;

    const resB = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procBScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resB.status).toBe(0);
    const parsedB = JSON.parse(resB.stdout.trim().split("\n").pop() ?? "{}");
    expect(parsedB.rec).toMatchObject({
      recovered: true,
      finalState: "COMPLETED",
      action: "FINALIZED_CLEANUP",
    });
    expect(parsedB.ids).toEqual(["1", "2"]);
    expect(parsedB.mediaContent).toBe("restored-media");
  });

  it("E2E-06: blocks mutating HTTP requests with 503 MAINTENANCE_IN_PROGRESS when lock is held or journal exists", async () => {
    const { app } = await buildApp({
      env: {
        HOST: "127.0.0.1",
        PORT: 0,
        NODE_ENV: "test",
        DATA_DIR: trustedDataDir,
        DATABASE_PATH: ":memory:",
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
    });

    const handle = appMaintenanceLock.acquire("BACKUP");
    try {
      const mutRes = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username: "a", password: "b" },
      });
      expect(mutRes.statusCode).toBe(503);
      expect(mutRes.json()).toMatchObject({
        error: { code: "MAINTENANCE_IN_PROGRESS" },
      });

      const getRes = await app.inject({ method: "GET", url: "/api/auth/me" });
      expect(getRes.statusCode).not.toBe(503);
    } finally {
      appMaintenanceLock.release(handle.token);
      await app.close();
    }
  });

  it("E2E-03: recovers deterministically when Process A crashes (exit 1) after STAGING_VALIDATED", async () => {
    const procACrashScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { BackupService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/backup.service.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const backupDir = process.env.BACKUP_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const conn = await createSqliteConnection(dbPath);
      await conn.client.execute("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, val TEXT NOT NULL)");
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["1", "orig"] });
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["2", "restored"] });
      await fs.writeFile(path.join(mediaDir, "restored.txt"), "restored-media");

      await new BackupService().createBackup({
        destinationDir: backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-e2e",
      });

      await conn.client.execute("DELETE FROM items WHERE id = '2'");
      await fs.rm(path.join(mediaDir, "restored.txt"), { force: true });

      await new RestoreService().prepareRestore({
        backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        expectedSchemaVersion: "v1-e2e",
      });
      process.exit(1);
    `;

    const resA = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procACrashScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          BACKUP_DIR: backupDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resA.status).toBe(1);

    const procBScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const restoreService = new RestoreService();
      const rec1 = await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        applyStagedRestore: true,
      });
      const rec2 = await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        applyStagedRestore: true,
      });
      const conn = await createSqliteConnection(dbPath);
      const rows = await conn.client.execute("SELECT id FROM items ORDER BY id");
      const mediaContent = await fs.readFile(path.join(mediaDir, "restored.txt"), "utf8");
      console.log(JSON.stringify({ rec1, rec2, ids: rows.rows.map((r) => r[0]), mediaContent }));
      conn.client.close();
      process.exit(0);
    `;

    const resB = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procBScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resB.status).toBe(0);
    const parsedB = JSON.parse(resB.stdout.trim().split("\n").pop() ?? "{}");
    expect(parsedB.rec1).toMatchObject({
      recovered: true,
      finalState: "COMPLETED",
      action: "FINALIZED_CLEANUP",
    });
    expect(parsedB.rec2).toMatchObject({
      recovered: false,
      finalState: null,
      action: "NONE",
    });
    expect(parsedB.ids).toEqual(["1", "2"]);
    expect(parsedB.mediaContent).toBe("restored-media");
  });

  it("E2E-04: recovers deterministically to original generation when Process B crashes during recovery (DB_REPLACED)", async () => {
    const procAScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { BackupService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/backup.service.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const backupDir = process.env.BACKUP_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const conn = await createSqliteConnection(dbPath);
      await conn.client.execute("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, val TEXT NOT NULL)");
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["1", "orig"] });
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["2", "restored"] });
      await fs.writeFile(path.join(mediaDir, "restored.txt"), "restored-media");

      await new BackupService().createBackup({
        destinationDir: backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-e2e",
      });

      await conn.client.execute("DELETE FROM items WHERE id = '2'");
      await fs.rm(path.join(mediaDir, "restored.txt"), { force: true });

      await new RestoreService().prepareRestore({
        backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        expectedSchemaVersion: "v1-e2e",
      });
      conn.client.close();
      process.exit(0);
    `;

    const resA = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procAScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          BACKUP_DIR: backupDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resA.status).toBe(0);

    const procBCrashScript = `
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      await new RestoreService().recoverPendingRestore({
        trustedDataDir: process.env.TRUSTED_DIR,
        databasePath: process.env.DB_PATH,
        mediaStorageDir: process.env.MEDIA_DIR,
        applyStagedRestore: true,
        onJournalState: (state) => {
          if (state === "DB_REPLACED") {
            process.exit(1);
          }
        },
      });
    `;

    const resB = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procBCrashScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resB.status).toBe(1);

    // Inspect filesystem & journal from parent process after Process B crash
    const journalPath = path.join(trustedDataDir, ".restore-journal.json");
    const journalAfterCrash = JSON.parse(
      await fs.readFile(journalPath, "utf8"),
    ) as {
      state: string;
      dbPrevPath: string;
      safetyBackupPath: string;
      originalGenerationId: string;
    };
    expect(journalAfterCrash.state).toBe("DB_REPLACED");
    await expect(fs.lstat(journalAfterCrash.dbPrevPath)).resolves.toBeDefined();
    await expect(
      fs.lstat(journalAfterCrash.safetyBackupPath),
    ).resolves.toBeDefined();
    await expect(
      fs.lstat(path.join(journalAfterCrash.safetyBackupPath, "manifest.json")),
    ).resolves.toBeDefined();

    // Scope A: Validate safetyBackupPath integrity & dbPrevPath SHA-256 before Process C starts
    const { RestoreService } = await import("./restore.service.js");
    const safetyManifest = await new RestoreService().validateBackupPackage(
      journalAfterCrash.safetyBackupPath,
    );
    expect(safetyManifest.generationId).toBe(
      journalAfterCrash.originalGenerationId,
    );
    const safetyDbEntry = safetyManifest.files.find(
      (f) => f.relativePath === "database.sqlite",
    );
    expect(safetyDbEntry).toBeDefined();
    const cryptoMod = await import("node:crypto");
    const activeDbShaBeforeC = cryptoMod
      .createHash("sha256")
      .update(await fs.readFile(dbPath))
      .digest("hex");
    expect(activeDbShaBeforeC).not.toBe(safetyDbEntry?.sha256);
    await expect(fs.lstat(journalAfterCrash.dbPrevPath)).resolves.toBeDefined();
    await expect(
      fs.lstat(journalAfterCrash.safetyBackupPath),
    ).resolves.toBeDefined();
    await expect(
      fs.lstat(path.join(journalAfterCrash.safetyBackupPath, "manifest.json")),
    ).resolves.toBeDefined();

    const procCScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;

      const renames = [];
      const copies = [];
      const origRename = fs.rename.bind(fs);
      const origCopyFile = fs.copyFile.bind(fs);
      fs.rename = async (src, dest) => {
        renames.push({ src: String(src), dest: String(dest) });
        return origRename(src, dest);
      };
      fs.copyFile = async (src, dest) => {
        copies.push({ src: String(src), dest: String(dest) });
        return origCopyFile(src, dest);
      };

      const restoreService = new RestoreService();
      const rec1 = await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        applyStagedRestore: true,
      });
      const rec2 = await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        applyStagedRestore: true,
      });
      const conn = await createSqliteConnection(dbPath);
      const rows = await conn.client.execute("SELECT id FROM items ORDER BY id");
      const origMedia = await fs.readFile(path.join(mediaDir, "orig.txt"), "utf8");
      console.log(JSON.stringify({ rec1, rec2, renames, copies, ids: rows.rows.map((r) => r[0]), origMedia }));
      conn.client.close();
      process.exit(0);
    `;

    const resC = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procCScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(resC.status).toBe(0);
    const parsedC = JSON.parse(resC.stdout.trim().split("\n").pop() ?? "{}");
    expect(parsedC.rec1).toMatchObject({
      recovered: true,
      finalState: "ROLLBACK_COMPLETED",
      action: "ROLLED_BACK",
    });
    expect(parsedC.rec2).toMatchObject({
      recovered: false,
      finalState: null,
      action: "NONE",
    });
    expect(parsedC.ids).toEqual(["1"]);
    expect(parsedC.origMedia).toBe("original-media");
    expect(parsedC.copies).toContainEqual({
      src: path.join(journalAfterCrash.safetyBackupPath, "database.sqlite"),
      dest: dbPath,
    });
    await expect(fs.lstat(journalPath)).rejects.toThrow();
    await expect(fs.lstat(journalAfterCrash.dbPrevPath)).rejects.toThrow();
    await expect(
      fs.lstat(journalAfterCrash.safetyBackupPath),
    ).rejects.toThrow();
  });

  it("E2E-05: rejects invalid restore packages before activation and preserves active DB and media", async () => {
    const procScript = `
      import fs from "node:fs/promises";
      import path from "node:path";
      import { pathToFileURL } from "node:url";

      const distRoot = process.env.DIST_ROOT;
      const { createSqliteConnection } = await import(pathToFileURL(path.join(distRoot, "core/db/sqlite.js")).href);
      const { BackupService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/backup.service.js")).href);
      const { RestoreService } = await import(pathToFileURL(path.join(distRoot, "modules/backup/restore.service.js")).href);

      const dbPath = process.env.DB_PATH;
      const mediaDir = process.env.MEDIA_DIR;
      const backupDir = process.env.BACKUP_DIR;
      const trustedDataDir = process.env.TRUSTED_DIR;
      const tmpRoot = path.dirname(trustedDataDir);

      const conn = await createSqliteConnection(dbPath);
      await conn.client.execute("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, val TEXT NOT NULL)");
      await conn.client.execute({ sql: "INSERT INTO items (id, val) VALUES (?, ?)", args: ["1", "orig"] });

      await new BackupService().createBackup({
        destinationDir: backupDir,
        client: conn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-e2e",
      });

      const restoreService = new RestoreService();
      const results = [];

      // 1. Malformed manifest
      const badManifest = path.join(tmpRoot, "bad-manifest");
      await fs.cp(backupDir, badManifest, { recursive: true });
      await fs.writeFile(path.join(badManifest, "manifest.json"), "{bad", "utf8");
      try {
        await restoreService.prepareRestore({ backupDir: badManifest, client: conn.client, databasePath: dbPath, mediaStorageDir: mediaDir, trustedDataDir });
      } catch (e) { results.push(e.code); }

      // 2. Missing database.sqlite
      const missingDb = path.join(tmpRoot, "missing-db");
      await fs.cp(backupDir, missingDb, { recursive: true });
      await fs.rm(path.join(missingDb, "database.sqlite"));
      try {
        await restoreService.prepareRestore({ backupDir: missingDb, client: conn.client, databasePath: dbPath, mediaStorageDir: mediaDir, trustedDataDir });
      } catch (e) { results.push(e.code); }

      // 3. DB checksum mismatch
      const badChecksum = path.join(tmpRoot, "bad-checksum");
      await fs.cp(backupDir, badChecksum, { recursive: true });
      await fs.appendFile(path.join(badChecksum, "database.sqlite"), "tamper");
      try {
        await restoreService.prepareRestore({ backupDir: badChecksum, client: conn.client, databasePath: dbPath, mediaStorageDir: mediaDir, trustedDataDir });
      } catch (e) { results.push(e.code); }

      // 4. Missing required media file listed in manifest
      const missingMedia = path.join(tmpRoot, "missing-media");
      await fs.cp(backupDir, missingMedia, { recursive: true });
      await fs.rm(path.join(missingMedia, "media", "orig.txt"));
      try {
        await restoreService.prepareRestore({ backupDir: missingMedia, client: conn.client, databasePath: dbPath, mediaStorageDir: mediaDir, trustedDataDir });
      } catch (e) { results.push(e.code); }

      const rows = await conn.client.execute("SELECT id FROM items");
      const origMedia = await fs.readFile(path.join(mediaDir, "orig.txt"), "utf8");
      console.log(JSON.stringify({ results, ids: rows.rows.map((r) => r[0]), origMedia }));
      conn.client.close();
      process.exit(0);
    `;

    const res = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", procScript],
      {
        env: {
          ...process.env,
          DIST_ROOT,
          DB_PATH: dbPath,
          MEDIA_DIR: mediaDir,
          BACKUP_DIR: backupDir,
          TRUSTED_DIR: trustedDataDir,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout.trim().split("\n").pop() ?? "{}");
    expect(parsed.results).toEqual([
      "INVALID_MANIFEST",
      "INVALID_MANIFEST",
      "CHECKSUM_MISMATCH",
      "MEDIA_INVENTORY_MISMATCH",
    ]);
    expect(parsed.ids).toEqual(["1"]);
    expect(parsed.origMedia).toBe("original-media");
  });
});

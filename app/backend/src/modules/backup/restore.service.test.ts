import type { Client } from "@libsql/client";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSqliteConnection } from "../../core/db/sqlite.js";
import { appMaintenanceLock } from "./backup.lock.js";
import { BackupService } from "./backup.service.js";
import { RestoreService, RestoreServiceError } from "./restore.service.js";

describe("WP-03 RestoreService Integration, Security & Crash Recovery", () => {
  let tmpRoot: string;
  let trustedDataDir: string;
  let dbPath: string;
  let mediaDir: string;
  let backupDir: string;
  let dbConn: Awaited<ReturnType<typeof createSqliteConnection>>;
  const backupService = new BackupService();
  const restoreService = new RestoreService();

  function createProcessIsolatedClient(targetDbPath: string): Client {
    return {
      execute: async (stmt: string | { sql: string; args?: unknown[] }) => {
        const sql = typeof stmt === "string" ? stmt : stmt.sql;
        const args = typeof stmt === "string" ? [] : (stmt.args ?? []);
        const script = `
          const { createClient } = require("@libsql/client");
          (async () => {
            const c = createClient({ url: process.env.DB_URL });
            const sqlUpper = process.env.SQL.trim().toUpperCase();
            if (!sqlUpper.startsWith("PRAGMA INTEGRITY_CHECK") && !sqlUpper.startsWith("PRAGMA FOREIGN_KEY_CHECK") && !sqlUpper.startsWith("SELECT ")) {
              await c.execute("PRAGMA journal_mode = WAL");
              await c.execute("PRAGMA foreign_keys = ON");
            }
            const res = await c.execute({ sql: process.env.SQL, args: JSON.parse(process.env.ARGS) });
            console.log(JSON.stringify({ rows: res.rows.map((r) => Object.values(r)) }));
            c.close();
          })().catch((e) => { console.error(e); process.exit(1); });
        `;
        const out = execFileSync(process.execPath, ["-e", script], {
          env: {
            ...process.env,
            DB_URL: "file:" + path.resolve(targetDbPath).replace(/\\/g, "/"),
            SQL: sql,
            ARGS: JSON.stringify(args),
          },
          encoding: "utf8",
        });
        const parsed = JSON.parse(out.trim().split("\n").pop() ?? "{}") as {
          rows: unknown[][];
        };
        return { rows: parsed.rows } as never;
      },
      close: () => {},
    } as never;
  }

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "rem-wp03-"));
    trustedDataDir = path.join(tmpRoot, "data");
    dbPath = path.join(trustedDataDir, "app.sqlite");
    mediaDir = path.join(trustedDataDir, "media");
    backupDir = path.join(tmpRoot, "backup-pkg");

    await fs.mkdir(mediaDir, { recursive: true });
    await fs.writeFile(
      path.join(mediaDir, "orig.txt"),
      "original-media-content",
    );

    // Seed DB in a single child process so Windows releases the file handle immediately on exit
    const seedScript = `
      const { createClient } = require("@libsql/client");
      (async () => {
        const c = createClient({ url: process.env.DB_URL });
        await c.execute("PRAGMA journal_mode = WAL");
        await c.execute("PRAGMA foreign_keys = ON");
        await c.execute("CREATE TABLE IF NOT EXISTS test_items (id TEXT PRIMARY KEY, label TEXT NOT NULL)");
        await c.execute({ sql: "INSERT INTO test_items (id, label) VALUES (?, ?)", args: ["u-orig", "origuser"] });
        await c.execute({ sql: "INSERT INTO test_items (id, label) VALUES (?, ?)", args: ["u-restored", "restoreduser"] });
        await c.execute("PRAGMA wal_checkpoint(TRUNCATE)");
        c.close();
      })().catch((e) => { console.error(e); process.exit(1); });
    `;
    execFileSync(process.execPath, ["-e", seedScript], {
      env: {
        ...process.env,
        DB_URL: "file:" + path.resolve(dbPath).replace(/\\/g, "/"),
      },
      encoding: "utf8",
    });

    dbConn = { client: createProcessIsolatedClient(dbPath) } as never;

    await fs.writeFile(
      path.join(mediaDir, "restored.txt"),
      "restored-media-content",
    );

    await backupService.createBackup({
      destinationDir: backupDir,
      client: dbConn.client,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir,
      schemaVersion: "v1-test",
    });

    // Revert active DB & media back to "original" state
    await dbConn.client.execute(
      "DELETE FROM test_items WHERE id = 'u-restored'",
    );
    await fs.rm(path.join(mediaDir, "restored.txt"), { force: true });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    try {
      dbConn.client.close();
    } catch {
      // ignore if already closed by restore
    }
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  });

  it("FS-19: performs valid full restore happy path and cleans up safety/journal", async () => {
    let activeClient = dbConn.client;
    const result = await restoreService.restore({
      backupDir,
      client: activeClient,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir,
      expectedSchemaVersion: "v1-test",
      closeClient: async () => {
        activeClient.close();
      },
      reopenClient: async () => {
        activeClient = createProcessIsolatedClient(dbPath);
        return activeClient;
      },
    });

    expect(result.schemaVersion).toBe("v1-test");
    expect(result.mediaFileCount).toBe(2);
    expect(appMaintenanceLock.getStatus().locked).toBe(false);

    const users = await activeClient.execute(
      "SELECT id FROM test_items ORDER BY id",
    );
    expect(users.rows.map((r) => r[0])).toEqual(["u-orig", "u-restored"]);
    activeClient.close();

    const restoredMedia = await fs.readFile(
      path.join(mediaDir, "restored.txt"),
      "utf8",
    );
    expect(restoredMedia).toBe("restored-media-content");

    // Journal should be cleaned up
    await expect(
      fs.lstat(path.join(trustedDataDir, ".restore-journal.json")),
    ).rejects.toThrow();
  });

  it("FS-05, FS-06, FS-07, FS-17: rejects malformed manifest, checksum mismatch, incompatible version, and media inventory mismatch without touching active data", async () => {
    // FS-05: Malformed manifest
    const badManifestDir = path.join(tmpRoot, "bad-manifest");
    await fs.cp(backupDir, badManifestDir, { recursive: true });
    await fs.writeFile(
      path.join(badManifestDir, "manifest.json"),
      "{bad-json",
      "utf8",
    );
    await expect(
      restoreService.restore({
        backupDir: badManifestDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
      }),
    ).rejects.toMatchObject({ code: "INVALID_MANIFEST", statusCode: 400 });

    // FS-07: Unsupported schemaVersion
    await expect(
      restoreService.restore({
        backupDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        expectedSchemaVersion: "v999-unsupported",
      }),
    ).rejects.toMatchObject({ code: "INCOMPATIBLE_VERSION", statusCode: 422 });

    // FS-06: DB checksum mismatch
    const badDbDir = path.join(tmpRoot, "bad-db");
    await fs.cp(backupDir, badDbDir, { recursive: true });
    await fs.appendFile(
      path.join(badDbDir, "database.sqlite"),
      "corrupt-bytes",
    );
    await expect(
      restoreService.restore({
        backupDir: badDbDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
      }),
    ).rejects.toMatchObject({ code: "CHECKSUM_MISMATCH", statusCode: 422 });

    // FS-17: Media inventory mismatch (extra file)
    const badMediaDir = path.join(tmpRoot, "bad-media");
    await fs.cp(backupDir, badMediaDir, { recursive: true });
    await fs.writeFile(
      path.join(badMediaDir, "media", "unexpected.txt"),
      "extra",
    );
    await expect(
      restoreService.restore({
        backupDir: badMediaDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
      }),
    ).rejects.toMatchObject({
      code: "MEDIA_INVENTORY_MISMATCH",
      statusCode: 422,
    });

    expect(appMaintenanceLock.getStatus().locked).toBe(false);
    // Active DB still has only u-orig
    const users = await dbConn.client.execute("SELECT id FROM test_items");
    expect(users.rows.map((r) => r[0])).toEqual(["u-orig"]);
  });

  it("FS-03 & FS-08: rejects concurrent lock and symlink in backup package", async () => {
    const handle = appMaintenanceLock.acquire("BACKUP");
    try {
      await expect(
        restoreService.restore({
          backupDir,
          client: dbConn.client,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
          trustedDataDir,
        }),
      ).rejects.toMatchObject({
        code: "OPERATION_IN_PROGRESS",
        statusCode: 409,
      });
    } finally {
      appMaintenanceLock.release(handle.token);
    }

    // FS-08: Deterministic symlink rejection via lstat spy
    const origLstat = fs.lstat.bind(fs);
    vi.spyOn(fs, "lstat").mockImplementation(async (target) => {
      if (
        path.resolve(String(target)) ===
        path.resolve(path.join(backupDir, "manifest.json"))
      ) {
        return {
          isSymbolicLink: () => true,
          isDirectory: () => false,
          isFile: () => false,
        } as never;
      }
      return origLstat(target);
    });

    await expect(
      restoreService.restore({
        backupDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
      }),
    ).rejects.toMatchObject({ code: "UNSAFE_BACKUP_PATH", statusCode: 400 });
    expect(appMaintenanceLock.getStatus().locked).toBe(false);
  });

  it("FS-10 & FS-23: recovers deterministically from crash at DB_REPLACE_IN_PROGRESS (even after staged DB moved) and is idempotent", async () => {
    await expect(
      restoreService.restore({
        backupDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        reopenClient: async () => createProcessIsolatedClient(dbPath),
        onJournalState: async (state) => {
          if (state === "DB_REPLACED") {
            throw new Error("SIMULATED_CRASH_AFTER_DB_REPLACED");
          }
        },
      }),
    ).rejects.toThrow();

    expect(appMaintenanceLock.getStatus().locked).toBe(false);

    // Startup recovery rolls back DB to original generation
    const rec1 = await restoreService.recoverPendingRestore({
      trustedDataDir,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
    });
    expect(rec1).toMatchObject({
      recovered: true,
      finalState: "ROLLBACK_COMPLETED",
      action: "ROLLED_BACK",
    });

    // 2nd restart is idempotent
    const rec2 = await restoreService.recoverPendingRestore({
      trustedDataDir,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
    });
    expect(rec2).toMatchObject({
      recovered: false,
      finalState: null,
      action: "NONE",
    });

    const verifyConn = { client: createProcessIsolatedClient(dbPath) };
    const users = await verifyConn.client.execute("SELECT id FROM test_items");
    expect(users.rows.map((r) => r[0])).toEqual(["u-orig"]);
    verifyConn.client.close();
  });

  it("FS-11 & FS-24: recovers from MEDIA_REPLACE_IN_PROGRESS and falls back to safetyBackupPath when .prev is missing", async () => {
    await expect(
      restoreService.restore({
        backupDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        onJournalState: async (state, journal) => {
          if (state === "MEDIA_REPLACE_IN_PROGRESS") {
            // Simulate .prev missing/corrupt while active DB was already replaced
            if (journal.dbPrevPath) {
              await fs.rm(journal.dbPrevPath, { force: true });
            }
            throw new Error("SIMULATED_CRASH_MEDIA_REPLACE");
          }
        },
      }),
    ).rejects.toThrow();

    const rec = await restoreService.recoverPendingRestore({
      trustedDataDir,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
    });
    expect(rec).toMatchObject({
      recovered: true,
      finalState: "ROLLBACK_COMPLETED",
      action: "ROLLED_BACK",
    });

    const verifyConn = { client: createProcessIsolatedClient(dbPath) };
    const users = await verifyConn.client.execute("SELECT id FROM test_items");
    expect(users.rows.map((r) => r[0])).toEqual(["u-orig"]);
    verifyConn.client.close();
    await expect(
      fs.readFile(path.join(mediaDir, "orig.txt"), "utf8"),
    ).resolves.toBe("original-media-content");
  });

  it("FS-18: completes cleanup idempotently when crashing after POST_VALIDATE_OK", async () => {
    await expect(
      restoreService.restore({
        backupDir,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        reopenClient: async () => createProcessIsolatedClient(dbPath),
        onJournalState: async (state) => {
          if (state === "POST_VALIDATE_OK") {
            throw new Error("SIMULATED_CRASH_POST_VALIDATE_OK");
          }
        },
      }),
    ).rejects.toThrow();

    const rec = await restoreService.recoverPendingRestore({
      trustedDataDir,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
    });
    expect(rec).toMatchObject({
      recovered: true,
      finalState: "COMPLETED",
      action: "FINALIZED_CLEANUP",
    });

    const verifyConn = { client: createProcessIsolatedClient(dbPath) };
    const users = await verifyConn.client.execute(
      "SELECT id FROM test_items ORDER BY id",
    );
    expect(users.rows.map((r) => r[0])).toEqual(["u-orig", "u-restored"]);
    verifyConn.client.close();
  });

  it("FS-21 & FS-13: fails closed with RECOVERY_REQUIRED (503) on corrupt journal or missing safetyBackupPath", async () => {
    const journalPath = path.join(trustedDataDir, ".restore-journal.json");
    await fs.writeFile(journalPath, "{corrupt-truncated-json", "utf8");

    await expect(
      restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
      }),
    ).rejects.toMatchObject({ code: "RECOVERY_REQUIRED", statusCode: 503 });

    // FS-13: Missing safetyBackupPath during DB_REPLACED -> RECOVERY_REQUIRED
    await fs.writeFile(
      journalPath,
      JSON.stringify({
        restoreId: "00000000-0000-4000-8000-000000000001",
        state: "DB_REPLACED",
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        safetyBackupPath: path.join(trustedDataDir, "nonexistent-safety"),
        dbStagingDir: null,
        mediaStagingDir: null,
        dbPrevPath: null,
        mediaPrevDir: null,
        originalGenerationId: null,
        restoredGenerationId: null,
      }),
      "utf8",
    );

    let caught: unknown;
    try {
      await restoreService.recoverPendingRestore({
        trustedDataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RestoreServiceError);
    expect(caught).toMatchObject({
      code: "RECOVERY_REQUIRED",
      statusCode: 503,
    });
  });
});

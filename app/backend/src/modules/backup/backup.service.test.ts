import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqliteConnection } from "../../core/db/sqlite.js";
import {
  applyAuthMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../../core/db/migrate.js";
import { appMaintenanceLock } from "./backup.lock.js";
import { parseBackupManifest } from "./backup.manifest.js";
import { BackupService, BackupServiceError } from "./backup.service.js";

describe("WP-02 BackupService Integration & Security", () => {
  let tmpRoot: string;
  let trustedDataDir: string;
  let dbPath: string;
  let mediaDir: string;
  let dbConn: Awaited<ReturnType<typeof createSqliteConnection>>;
  const service = new BackupService();

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "rem-wp02-"));
    trustedDataDir = path.join(tmpRoot, "data");
    dbPath = path.join(trustedDataDir, "app.db");
    mediaDir = path.join(trustedDataDir, "media");
    await fs.mkdir(mediaDir, { recursive: true });
    dbConn = await createSqliteConnection(dbPath);
    await applyAuthMigrations(dbConn.client);
    await applySourceMigrations(dbConn.client);
    await applyPropertyMigrations(dbConn.client);
  });

  afterEach(async () => {
    dbConn.client.close();
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  });

  it("creates a consistent SQLite VACUUM INTO + media backup with valid SHA-256 manifest", async () => {
    const sampleMedia = path.join(mediaDir, "prop-1", "photo.jpg");
    await fs.mkdir(path.dirname(sampleMedia), { recursive: true });
    await fs.writeFile(sampleMedia, Buffer.from("fake-jpeg-bytes"));

    const dest = path.join(tmpRoot, "backups", "bk-1");
    await fs.mkdir(path.dirname(dest), { recursive: true });

    const res = await service.createBackup({
      destinationDir: dest,
      client: dbConn.client,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir,
      schemaVersion: "v1-test",
    });

    expect(res.mediaFileCount).toBe(1);
    expect(appMaintenanceLock.getStatus().locked).toBe(false);

    const manifestRaw = JSON.parse(await fs.readFile(res.manifestPath, "utf8"));
    const manifest = parseBackupManifest(manifestRaw);
    expect(manifest.generationId).toBe(res.generationId);
    expect(manifest.files.map((f) => f.relativePath)).toEqual([
      "database.sqlite",
      "media/prop-1/photo.jpg",
    ]);

    // Verify backed-up SQLite DB opens independently
    const backupDbConn = await createSqliteConnection(
      path.join(dest, "database.sqlite"),
    );
    const check = await backupDbConn.client.execute("PRAGMA integrity_check");
    expect((check.rows[0] as Record<string, unknown>)?.integrity_check).toBe(
      "ok",
    );
    backupDbConn.client.close();
  });

  it("rejects existing destination and unsafe destination inside trustedDataDir", async () => {
    const existingDest = path.join(tmpRoot, "existing-bk");
    await fs.mkdir(existingDest, { recursive: true });

    await expect(
      service.createBackup({
        destinationDir: existingDest,
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-test",
      }),
    ).rejects.toMatchObject({ code: "DESTINATION_EXISTS" });

    await expect(
      service.createBackup({
        destinationDir: path.join(trustedDataDir, "nested-bk"),
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "v1-test",
      }),
    ).rejects.toMatchObject({ code: "INVALID_DESTINATION" });

    expect(appMaintenanceLock.getStatus().locked).toBe(false);
  });

  it("rejects concurrent backup and releases lock on failure", async () => {
    const handle = appMaintenanceLock.acquire("RESTORE");
    try {
      await expect(
        service.createBackup({
          destinationDir: path.join(tmpRoot, "bk-concurrent"),
          client: dbConn.client,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
          trustedDataDir,
          schemaVersion: "v1-test",
        }),
      ).rejects.toBeInstanceOf(BackupServiceError);
    } finally {
      appMaintenanceLock.release(handle.token);
    }
    expect(appMaintenanceLock.getStatus().locked).toBe(false);
  });

  it("fails closed when media root is missing or schemaVersion is missing, and preserves filename whitespace", async () => {
    await expect(
      service.createBackup({
        destinationDir: path.join(tmpRoot, "bk-no-schema"),
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        trustedDataDir,
        schemaVersion: "",
      }),
    ).rejects.toMatchObject({ code: "INVALID_MANIFEST" });

    await expect(
      service.createBackup({
        destinationDir: path.join(tmpRoot, "bk-missing-media"),
        client: dbConn.client,
        databasePath: dbPath,
        mediaStorageDir: path.join(tmpRoot, "nonexistent-media"),
        trustedDataDir,
        schemaVersion: "v1-test",
      }),
    ).rejects.toMatchObject({ code: "INVALID_DESTINATION" });

    const spacedFile = path.join(mediaDir, "prop-1", "my photo.jpg");
    await fs.mkdir(path.dirname(spacedFile), { recursive: true });
    await fs.writeFile(spacedFile, Buffer.from("spaced"));
    const dest = path.join(tmpRoot, "bk-spaced");
    const res = await service.createBackup({
      destinationDir: dest,
      client: dbConn.client,
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir,
      schemaVersion: "v1-test",
    });
    const manifest = parseBackupManifest(
      JSON.parse(await fs.readFile(res.manifestPath, "utf8")),
    );
    expect(
      manifest.files.some(
        (f) => f.relativePath === "media/prop-1/my photo.jpg",
      ),
    ).toBe(true);
  });

  it("rejects destination containing database/media directory independently of trustedDataDir", async () => {
    const isolatedTrusted = await fs.mkdtemp(
      path.join(os.tmpdir(), "rem-trusted-iso-"),
    );
    try {
      await expect(
        service.createBackup({
          destinationDir: path.dirname(dbPath),
          client: dbConn.client,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
          trustedDataDir: isolatedTrusted,
          schemaVersion: "v1-test",
        }),
      ).rejects.toMatchObject({ code: "INVALID_DESTINATION" });
    } finally {
      await fs
        .rm(isolatedTrusted, { recursive: true, force: true })
        .catch(() => {});
    }
  });
});

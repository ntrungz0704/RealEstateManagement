import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSqliteConnection } from "../src/core/db/sqlite.js";
import {
  applyAuthMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../src/core/db/migrate.js";
import { mediaDeletionTasks } from "../src/core/db/schema.js";
import { MediaService } from "../src/modules/property/media.service.js";
import { PropertyService } from "../src/modules/property/property.service.js";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  MediaSecurityError,
  commitStagedMediaDeletion,
  computeDeterministicStagedPath,
  ensureVerifiedStorageRoot,
  readContainedMediaFile,
  resolveContainedMediaPath,
  restoreStagedMediaFile,
  stageMediaFileForDeletion,
  validateFileContentAndExtension,
  writeMediaFileSafely,
} from "../src/modules/property/mediaStorage.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

const PNG_MAGIC = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const PDF_MAGIC = Buffer.from("%PDF-1.4\n%test\n", "ascii");

function buildMultipartPayload(
  filename: string,
  content: Buffer,
  contentType = "application/octet-stream",
) {
  const boundary = "----TestBoundary12345";
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    "utf8",
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return {
    boundary,
    payload: Buffer.concat([header, content, footer]),
  };
}

describe("PBI-004 Media Storage Security & Containment", () => {
  let built: BuiltApp | undefined;
  const tempDirs: string[] = [];

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Ignore Windows file-handle cleanup EPERM
      }
    }
  });

  function makeTempDir(prefix = "rem-media-sec-"): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  it("rejects lexical path traversal, Windows traversal, and absolute path injection", () => {
    const root = makeTempDir();
    expect(() => resolveContainedMediaPath(root, "../secret.txt")).toThrow();
    expect(() =>
      resolveContainedMediaPath(root, "..\\..\\secret.txt"),
    ).toThrow();
    expect(() => resolveContainedMediaPath(root, "/etc/passwd")).toThrow();
    expect(() =>
      resolveContainedMediaPath(root, "C:\\Windows\\System32\\cmd.exe"),
    ).toThrow();
  });

  it("DEF-06: rejects symlink pointing outside storage root (explicitly skipped if OS disallows symlinks)", (ctx) => {
    const root = makeTempDir("rem-root-");
    const outside = makeTempDir("rem-outside-");
    const outsideFile = path.join(outside, "secret.txt");
    fs.writeFileSync(outsideFile, "top-secret");

    const symlinkPath = path.join(root, "escape-link");
    try {
      fs.symlinkSync(outside, symlinkPath, "junction");
    } catch {
      ctx.skip("OS/environment does not permit symlink creation");
      return;
    }

    expect(() =>
      resolveContainedMediaPath(root, "escape-link/secret.txt"),
    ).toThrow(MediaSecurityError);
    expect(() =>
      readContainedMediaFile(root, "escape-link/secret.txt"),
    ).toThrow(MediaSecurityError);
  });

  it("DEF-05 & DEF-06: rejects dangling symlinks and symlinked storage root", (ctx) => {
    const parent = makeTempDir("rem-parent-");
    const root = path.join(parent, "media-root");
    fs.mkdirSync(root);

    const danglingLink = path.join(root, "dangling.png");
    const symlinkRoot = path.join(parent, "symlink-root");
    try {
      fs.symlinkSync(path.join(parent, "does-not-exist.png"), danglingLink);
      fs.symlinkSync(root, symlinkRoot, "junction");
    } catch {
      ctx.skip("OS/environment does not permit symlink creation");
      return;
    }

    expect(() => resolveContainedMediaPath(root, "dangling.png")).toThrow(
      MediaSecurityError,
    );
    expect(() => ensureVerifiedStorageRoot(symlinkRoot)).toThrow(
      MediaSecurityError,
    );
  });

  it("DEF-02: supports staged deletion, commit, and restoration on DB failure", () => {
    const root = makeTempDir("rem-stage-");
    writeMediaFileSafely(root, "prop-1/img.png", PNG_MAGIC);

    const staged = stageMediaFileForDeletion(root, "prop-1/img.png");
    expect(staged).not.toBeNull();
    expect(() => readContainedMediaFile(root, "prop-1/img.png")).toThrow(
      MediaSecurityError,
    );

    // Simulate DB failure -> restore staged file
    restoreStagedMediaFile(staged!, root, "prop-1/img.png");
    const restored = readContainedMediaFile(root, "prop-1/img.png");
    expect(restored.equals(PNG_MAGIC)).toBe(true);

    // Stage again and commit
    const staged2 = stageMediaFileForDeletion(root, "prop-1/img.png");
    commitStagedMediaDeletion(staged2!);
    expect(stageMediaFileForDeletion(root, "prop-1/img.png")).toBeNull();
  });

  it("rejects invalid MIME/content, extension mismatches, and duplicate storage filenames", () => {
    expect(() =>
      validateFileContentAndExtension(
        Buffer.from("<script>alert(1)</script>"),
        "evil.html",
      ),
    ).toThrow(MediaSecurityError);

    // Extension/content mismatch: .png extension with PDF magic bytes
    expect(() =>
      validateFileContentAndExtension(PDF_MAGIC, "fake.png"),
    ).toThrow(MediaSecurityError);

    const root = makeTempDir();
    writeMediaFileSafely(root, "prop-1/file1.png", PNG_MAGIC);
    expect(() =>
      writeMediaFileSafely(root, "prop-1/file1.png", PNG_MAGIC),
    ).toThrow(MediaSecurityError);
  });

  it("enforces upload size limits, cross-property isolation, safe read, and safe deletion via API", async () => {
    const dataDir = makeTempDir("rem-app-data-");
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
      DATA_DIR: dataDir,
      MAX_IMAGE_UPLOAD_MB: "1",
      MAX_PDF_UPLOAD_MB: "1",
    });
    built = await buildApp({ env, logger: false });

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    const cookie = extractCookie(setupRes.headers["set-cookie"]);

    const p1Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Property 1",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
      },
    });
    const p1Id = p1Res.json().data.id;

    const p2Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Property 2",
        transactionType: "RENT",
        propertyTypeCode: "APARTMENT",
      },
    });
    const p2Id = p2Res.json().data.id;

    // Upload valid PNG to Property 1
    const mp = buildMultipartPayload("photo.png", PNG_MAGIC, "image/png");
    const upRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/properties/${p1Id}/media`,
      headers: {
        cookie,
        "content-type": `multipart/form-data; boundary=${mp.boundary}`,
      },
      payload: mp.payload,
    });
    expect(upRes.statusCode).toBe(201);
    const mediaItem = upRes.json().data;
    expect(mediaItem.mediaType).toBe("IMAGE");
    expect("relativeFilePath" in mediaItem).toBe(false);

    // Cross-property access blocked
    const crossRead = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${p2Id}/media/${mediaItem.id}`,
      headers: { cookie },
    });
    expect(crossRead.statusCode).toBe(404);

    // Valid read
    const okRead = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${p1Id}/media/${mediaItem.id}`,
      headers: { cookie },
    });
    expect(okRead.statusCode).toBe(200);

    // Oversized image (> 1MB) rejected
    const bigPng = Buffer.concat([PNG_MAGIC, Buffer.alloc(1024 * 1024 + 100)]);
    const bigMp = buildMultipartPayload("big.png", bigPng, "image/png");
    const bigRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/properties/${p1Id}/media`,
      headers: {
        cookie,
        "content-type": `multipart/form-data; boundary=${bigMp.boundary}`,
      },
      payload: bigMp.payload,
    });
    expect(bigRes.statusCode).toBe(413);

    // Delete media
    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${p1Id}/media/${mediaItem.id}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);
  });

  it("DEF-05B: rejects storageRoot outside trustedDataDir", () => {
    const dataDir = makeTempDir("rem-trusted-data-");
    const outsideRoot = makeTempDir("rem-outside-root-");

    expect(() => ensureVerifiedStorageRoot(outsideRoot, dataDir)).toThrow(
      MediaSecurityError,
    );
  });

  it("DEF-02: preserves durable recovery task on unlink failure and recovers idempotently", async () => {
    const dataDir = makeTempDir("rem-def02-");
    const dbConn = await createSqliteConnection(":memory:", 5000);
    await applyAuthMigrations(dbConn.client);
    await applySourceMigrations(dbConn.client);
    await applyPropertyMigrations(dbConn.client);

    const propService = new PropertyService(dbConn.db);
    const prop = await propService.createProperty({
      title: "DEF-02 Test Property",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
    });

    let failUnlink = true;
    const mediaService = new MediaService(
      dbConn.db,
      { dataDir, maxImageMb: 10, maxPdfMb: 20 },
      {
        stageForDeletion: stageMediaFileForDeletion,
        restoreStaged: restoreStagedMediaFile,
        commitDeletion: (
          stagedPath: string,
          storageRoot?: string,
          trustedDataDir?: string,
        ) => {
          if (failUnlink) {
            throw new Error("Simulated EACCES unlink failure");
          }
          return commitStagedMediaDeletion(
            stagedPath,
            storageRoot,
            trustedDataDir,
          );
        },
      },
    );

    const uploaded = await mediaService.uploadMedia(
      prop.id,
      PNG_MAGIC,
      "test.png",
    );

    // 1. Delete fails at physical unlink -> throws MEDIA_CLEANUP_PENDING
    await expect(
      mediaService.deleteMedia(prop.id, uploaded.id),
    ).rejects.toThrow(MediaSecurityError);

    // 2. Durable recovery task exists in SQLite
    const tasksBefore = await dbConn.db.select().from(mediaDeletionTasks);
    expect(tasksBefore).toHaveLength(1);
    expect(tasksBefore[0]!.status).toBe("PENDING_CLEANUP");
    expect(tasksBefore[0]!.lastError).toContain("Simulated EACCES");

    // 3. Clear failure and run recoverPendingDeletions()
    failUnlink = false;
    const rec1 = await mediaService.recoverPendingDeletions();
    expect(rec1).toEqual({ recovered: 1, failed: 0 });

    const tasksAfter = await dbConn.db.select().from(mediaDeletionTasks);
    expect(tasksAfter).toHaveLength(0);

    // 4. Repeated recovery is idempotent
    const rec2 = await mediaService.recoverPendingDeletions();
    expect(rec2).toEqual({ recovered: 0, failed: 0 });

    // 5. Tampered stagedPath in recovery task is rejected and preserved
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: "tampered-task-1",
      mediaId: "m-1",
      propertyId: prop.id,
      relativeFilePath: `${prop.id}/x.png`,
      stagedPath: path.join(dataDir, "outside-secret.txt"),
      status: "PENDING_CLEANUP",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const recTampered = await mediaService.recoverPendingDeletions();
    expect(recTampered).toEqual({ recovered: 0, failed: 1 });
    const tamperedRows = await dbConn.db.select().from(mediaDeletionTasks);
    expect(tamperedRows).toHaveLength(1);
    expect(tamperedRows[0]!.lastError).toBeTruthy();

    dbConn.close();
  });

  it("DEF-05: restoreStagedMediaFile refuses to overwrite an unrelated existing file", () => {
    const root = makeTempDir("rem-no-overwrite-");
    writeMediaFileSafely(root, "prop-1/orig.png", PNG_MAGIC);
    const staged = stageMediaFileForDeletion(root, "prop-1/orig.png");
    expect(staged).not.toBeNull();

    // Unrelated file appears at targetPath
    writeMediaFileSafely(root, "prop-1/orig.png", PNG_MAGIC);

    expect(() =>
      restoreStagedMediaFile(staged!, root, "prop-1/orig.png"),
    ).toThrow(MediaSecurityError);
  });

  it("DEF-02: buildApp() automatically recovers pending deletion tasks on startup", async () => {
    const dataDir = makeTempDir("rem-startup-rec-");
    const dbDir = makeTempDir("rem-startup-db-");
    const dbPath = path.join(dbDir, "app.sqlite");

    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: dbPath,
      DATA_DIR: dataDir,
    });

    // First boot: create property, stage a file, and insert a PENDING_CLEANUP task
    const app1 = await buildApp({ env, logger: false });
    const storageRoot = path.resolve(dataDir, "media");
    writeMediaFileSafely(storageRoot, "p1/orphan.png", PNG_MAGIC, dataDir);
    const staged = stageMediaFileForDeletion(
      storageRoot,
      "p1/orphan.png",
      dataDir,
    );
    expect(staged).not.toBeNull();

    const dbConn = await createSqliteConnection(dbPath, 5000);
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: "startup-task-1",
      mediaId: "m-startup",
      propertyId: "p1",
      relativeFilePath: "p1/orphan.png",
      stagedPath: staged!,
      status: "PENDING_CLEANUP",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    dbConn.close();
    await app1.app.close();

    // Second boot: buildApp() should automatically unlink staged file and clear task
    const app2 = await buildApp({ env, logger: false });
    expect(fs.existsSync(staged!)).toBe(false);
    await app2.app.close();
  });

  it("DEF-02: recovers all crash windows (INTENT before rename, INTENT after rename before STAGED, both-exist, neither-exists)", async () => {
    const dataDir = makeTempDir("rem-crash-matrix-");
    const dbConn = await createSqliteConnection(":memory:", 5000);
    await applyAuthMigrations(dbConn.client);
    await applySourceMigrations(dbConn.client);
    await applyPropertyMigrations(dbConn.client);

    const propService = new PropertyService(dbConn.db);
    const prop = await propService.createProperty({
      title: "Crash Matrix Property",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
    });

    const mediaService = new MediaService(dbConn.db, {
      dataDir,
      maxImageMb: 10,
      maxPdfMb: 20,
    });
    const storageRoot = mediaService.getStorageRoot();

    // 1. Crash after INTENT persistence but before rename
    const m1 = await mediaService.uploadMedia(prop.id, PNG_MAGIC, "m1.png");
    const t1Id = "11111111-1111-4111-8111-111111111111";
    const s1 = computeDeterministicStagedPath(storageRoot, t1Id, dataDir);
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: t1Id,
      mediaId: m1.id,
      propertyId: prop.id,
      relativeFilePath: `${prop.id}/${m1.id}.png`,
      stagedPath: s1,
      status: "INTENT",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(await mediaService.recoverPendingDeletions()).toEqual({
      recovered: 1,
      failed: 0,
    });
    expect((await mediaService.getMediaFile(prop.id, m1.id)).buffer).toEqual(
      PNG_MAGIC,
    );

    // 2. Crash immediately after rename but before STAGED update
    const m2 = await mediaService.uploadMedia(prop.id, PNG_MAGIC, "m2.png");
    const t2Id = "22222222-2222-4222-8222-222222222222";
    const s2 = computeDeterministicStagedPath(storageRoot, t2Id, dataDir);
    stageMediaFileForDeletion(
      storageRoot,
      `${prop.id}/${m2.id}.png`,
      dataDir,
      s2,
    );
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: t2Id,
      mediaId: m2.id,
      propertyId: prop.id,
      relativeFilePath: `${prop.id}/${m2.id}.png`,
      stagedPath: s2,
      status: "INTENT",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(await mediaService.recoverPendingDeletions()).toEqual({
      recovered: 1,
      failed: 0,
    });
    expect((await mediaService.getMediaFile(prop.id, m2.id)).buffer).toEqual(
      PNG_MAGIC,
    );

    // 3. Both original and staged files exist -> preserves both, keeps task, records error
    const m3 = await mediaService.uploadMedia(prop.id, PNG_MAGIC, "m3.png");
    const t3Id = "33333333-3333-4333-8333-333333333333";
    const s3 = computeDeterministicStagedPath(storageRoot, t3Id, dataDir);
    fs.writeFileSync(s3, PNG_MAGIC);
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: t3Id,
      mediaId: m3.id,
      propertyId: prop.id,
      relativeFilePath: `${prop.id}/${m3.id}.png`,
      stagedPath: s3,
      status: "STAGED",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(await mediaService.recoverPendingDeletions()).toEqual({
      recovered: 0,
      failed: 1,
    });
    expect(fs.existsSync(s3)).toBe(true);

    // Clean up t3Id and test 4: Neither file exists while metadata remains
    await dbConn.db.delete(mediaDeletionTasks);
    const m4 = await mediaService.uploadMedia(prop.id, PNG_MAGIC, "m4.png");
    const t4Id = "44444444-4444-4444-8444-444444444444";
    const s4 = computeDeterministicStagedPath(storageRoot, t4Id, dataDir);
    fs.unlinkSync(path.join(storageRoot, prop.id, `${m4.id}.png`));
    await dbConn.db.insert(mediaDeletionTasks).values({
      id: t4Id,
      mediaId: m4.id,
      propertyId: prop.id,
      relativeFilePath: `${prop.id}/${m4.id}.png`,
      stagedPath: s4,
      status: "INTENT",
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(await mediaService.recoverPendingDeletions()).toEqual({
      recovered: 0,
      failed: 1,
    });

    dbConn.close();
  });
});

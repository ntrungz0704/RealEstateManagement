import type { Client } from "@libsql/client";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { createSqliteConnection } from "../../core/db/sqlite.js";
import { appMaintenanceLock } from "./backup.lock.js";
import {
  BACKUP_FORMAT_VERSION,
  BackupManifestError,
  GENERATION_ID_REGEX,
  isValidGenerationId,
  normalizeManifestRelativePath,
  parseBackupManifest,
  type BackupManifest,
} from "./backup.manifest.js";
import { BackupService } from "./backup.service.js";

export type RestoreJournalState =
  | "RESTORE_INTENT"
  | "PRE_RESTORE_BACKUP_READY"
  | "STAGING_VALIDATED"
  | "DB_REPLACE_IN_PROGRESS"
  | "DB_REPLACED"
  | "MEDIA_REPLACE_IN_PROGRESS"
  | "MEDIA_REPLACED"
  | "POST_VALIDATE_OK"
  | "ROLLBACK_IN_PROGRESS"
  | "ROLLBACK_COMPLETED"
  | "COMPLETED"
  | "RECOVERY_REQUIRED";

export interface RestoreJournal {
  restoreId: string;
  state: RestoreJournalState;
  startedAt: string;
  updatedAt: string;
  databasePath: string;
  mediaStorageDir: string;
  trustedDataDir: string;
  safetyBackupPath: string | null;
  dbStagingDir: string | null;
  mediaStagingDir: string | null;
  dbPrevPath: string | null;
  mediaPrevDir: string | null;
  originalGenerationId: string | null;
  restoredGenerationId: string | null;
  errorSummary?: string;
}

export type RestoreErrorCode =
  | "OPERATION_IN_PROGRESS"
  | "INVALID_DESTINATION"
  | "UNSAFE_BACKUP_PATH"
  | "INVALID_MANIFEST"
  | "INCOMPATIBLE_VERSION"
  | "CHECKSUM_MISMATCH"
  | "MEDIA_INVENTORY_MISMATCH"
  | "GENERATION_MISMATCH"
  | "CHECKPOINT_BUSY"
  | "SAFETY_BACKUP_FAILED"
  | "SAFETY_BACKUP_VALIDATION_FAILED"
  | "POST_VALIDATE_FAILED"
  | "RECOVERY_REQUIRED"
  | "RESTORE_IO_FAILED";

export class RestoreServiceError extends Error {
  public readonly cleanupError?: string;

  constructor(
    public readonly code: RestoreErrorCode,
    message: string,
    public readonly statusCode: number = 500,
    options?: { cause?: unknown; cleanupError?: string },
  ) {
    super(
      message,
      options?.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "RestoreServiceError";
    if (options?.cleanupError !== undefined) {
      this.cleanupError = options.cleanupError;
    }
  }
}

export interface RestoreOptions {
  backupDir: string;
  client: Client;
  databasePath: string;
  mediaStorageDir: string;
  trustedDataDir: string;
  expectedSchemaVersion?: string;
  onStageStart?: () => Promise<void> | void;
  closeClient?: () => Promise<void>;
  reopenClient?: () => Promise<Client>;
  /**
   * Optional test hook invoked immediately after a journal state is durably written.
   */
  onJournalState?: (
    state: RestoreJournalState,
    journal: RestoreJournal,
  ) => Promise<void> | void;
}

export interface RestoreResult {
  restoreId: string;
  restoredGenerationId: string;
  originalGenerationId: string;
  schemaVersion: string;
  mediaFileCount: number;
  cleanupWarning?: string;
}

export interface RecoveryOptions {
  trustedDataDir: string;
  databasePath: string;
  mediaStorageDir: string;
  /** When true (e.g. startup after controlled handoff), applies STAGING_VALIDATED instead of aborting it. */
  applyStagedRestore?: boolean;
  onJournalState?: (
    state: RestoreJournalState,
    journal: RestoreJournal,
  ) => Promise<void> | void;
}

export interface RecoveryResult {
  recovered: boolean;
  finalState: RestoreJournalState | null;
  action:
    | "NONE"
    | "ABORTED_CLEANUP"
    | "ROLLED_BACK"
    | "FINALIZED_CLEANUP"
    | "RECOVERY_REQUIRED";
}

const JOURNAL_FILENAME = ".restore-journal.json";

const restoreJournalSchema = z
  .object({
    restoreId: z.string().uuid(),
    state: z.enum([
      "RESTORE_INTENT",
      "PRE_RESTORE_BACKUP_READY",
      "STAGING_VALIDATED",
      "DB_REPLACE_IN_PROGRESS",
      "DB_REPLACED",
      "MEDIA_REPLACE_IN_PROGRESS",
      "MEDIA_REPLACED",
      "POST_VALIDATE_OK",
      "ROLLBACK_IN_PROGRESS",
      "ROLLBACK_COMPLETED",
      "COMPLETED",
      "RECOVERY_REQUIRED",
    ]),
    startedAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    databasePath: z.string().refine((p) => path.isAbsolute(p)),
    mediaStorageDir: z.string().refine((p) => path.isAbsolute(p)),
    trustedDataDir: z.string().refine((p) => path.isAbsolute(p)),
    safetyBackupPath: z
      .string()
      .refine((p) => path.isAbsolute(p))
      .nullable(),
    dbStagingDir: z
      .string()
      .refine((p) => path.isAbsolute(p))
      .nullable(),
    mediaStagingDir: z
      .string()
      .refine((p) => path.isAbsolute(p))
      .nullable(),
    dbPrevPath: z
      .string()
      .refine((p) => path.isAbsolute(p))
      .nullable(),
    mediaPrevDir: z
      .string()
      .refine((p) => path.isAbsolute(p))
      .nullable(),
    originalGenerationId: z.string().regex(GENERATION_ID_REGEX).nullable(),
    restoredGenerationId: z.string().regex(GENERATION_ID_REGEX).nullable(),
    errorSummary: z.string().optional(),
  })
  .strict();

function normalizeForCompare(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function validateJournalSemantics(
  journal: RestoreJournal,
  expected: { trustedDir: string; dbPath: string; mediaDir: string },
): void {
  const fail = (reason: string): never => {
    throw new RestoreServiceError("RECOVERY_REQUIRED", reason, 503);
  };

  if (
    normalizeForCompare(journal.databasePath) !==
    normalizeForCompare(expected.dbPath)
  ) {
    fail("Đường dẫn cơ sở dữ liệu trong nhật ký không khớp cấu hình.");
  }
  if (
    normalizeForCompare(journal.mediaStorageDir) !==
    normalizeForCompare(expected.mediaDir)
  ) {
    fail("Đường dẫn thư mục media trong nhật ký không khớp cấu hình.");
  }
  if (
    normalizeForCompare(journal.trustedDataDir) !==
    normalizeForCompare(expected.trustedDir)
  ) {
    fail(
      "Đường dẫn thư mục dữ liệu tin cậy trong nhật ký không khớp cấu hình.",
    );
  }

  const expectedDbPrev = `${expected.dbPath}.prev-${journal.restoreId}`;
  if (
    journal.dbPrevPath !== null &&
    normalizeForCompare(journal.dbPrevPath) !==
      normalizeForCompare(expectedDbPrev)
  ) {
    fail("Đường dẫn .prev cơ sở dữ liệu trong nhật ký không hợp lệ.");
  }

  const expectedMediaPrev = `${expected.mediaDir}.prev-${journal.restoreId}`;
  if (
    journal.mediaPrevDir !== null &&
    normalizeForCompare(journal.mediaPrevDir) !==
      normalizeForCompare(expectedMediaPrev)
  ) {
    fail("Đường dẫn .prev media trong nhật ký không hợp lệ.");
  }

  const expectedDbStaging = path.join(
    path.dirname(expected.dbPath),
    `.restore-db-staging-${journal.restoreId}`,
  );
  if (
    journal.dbStagingDir !== null &&
    normalizeForCompare(journal.dbStagingDir) !==
      normalizeForCompare(expectedDbStaging)
  ) {
    fail("Đường dẫn staging cơ sở dữ liệu trong nhật ký không hợp lệ.");
  }

  const expectedMediaStaging = path.join(
    path.dirname(expected.mediaDir),
    `.restore-media-staging-${journal.restoreId}`,
  );
  if (
    journal.mediaStagingDir !== null &&
    normalizeForCompare(journal.mediaStagingDir) !==
      normalizeForCompare(expectedMediaStaging)
  ) {
    fail("Đường dẫn staging media trong nhật ký không hợp lệ.");
  }

  const expectedSafety = path.join(
    path.dirname(expected.trustedDir),
    `.restore-safety-${journal.restoreId}`,
  );
  if (
    journal.safetyBackupPath !== null &&
    normalizeForCompare(journal.safetyBackupPath) !==
      normalizeForCompare(expectedSafety)
  ) {
    fail("Đường dẫn bản sao lưu an toàn trong nhật ký không hợp lệ.");
  }

  const needsSafetyStates: RestoreJournalState[] = [
    "PRE_RESTORE_BACKUP_READY",
    "STAGING_VALIDATED",
    "DB_REPLACE_IN_PROGRESS",
    "DB_REPLACED",
    "MEDIA_REPLACE_IN_PROGRESS",
    "MEDIA_REPLACED",
    "ROLLBACK_IN_PROGRESS",
  ];
  if (needsSafetyStates.includes(journal.state)) {
    if (!journal.safetyBackupPath || !journal.originalGenerationId) {
      fail(
        "Nhật ký thiếu thông tin bản sao lưu an toàn bắt buộc cho trạng thái hiện tại.",
      );
    }
  }
}

async function sha256File(
  filePath: string,
): Promise<{ sha256: string; sizeBytes: number }> {
  const buf = await fs.readFile(filePath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return { sha256, sizeBytes: buf.byteLength };
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.lstat(targetPath);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw err;
  }
}

async function assertNoSymlink(targetPath: string): Promise<void> {
  const stat = await fs.lstat(targetPath);
  if (stat.isSymbolicLink()) {
    throw new RestoreServiceError(
      "UNSAFE_BACKUP_PATH",
      "Không cho phép sử dụng liên kết tượng trưng (symlink) trong gói sao lưu.",
      400,
    );
  }
}

async function walkMediaFiles(
  rootDir: string,
  currentDir: string,
  out: string[],
): Promise<void> {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const stat = await fs.lstat(fullPath);
    if (stat.isSymbolicLink()) {
      throw new RestoreServiceError(
        "UNSAFE_BACKUP_PATH",
        "Không cho phép symlink trong thư mục media của bản sao lưu.",
        400,
      );
    }
    if (stat.isDirectory()) {
      await walkMediaFiles(rootDir, fullPath, out);
    } else if (stat.isFile()) {
      const rel = path.relative(rootDir, fullPath).split(path.sep).join("/");
      out.push(normalizeManifestRelativePath(rel));
    }
  }
}

async function copyDirRecursive(
  srcDir: string,
  destDir: string,
): Promise<void> {
  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const stat = await fs.lstat(srcPath);
    if (stat.isSymbolicLink()) {
      throw new RestoreServiceError(
        "UNSAFE_BACKUP_PATH",
        "Không cho phép symlink khi sao chép.",
        400,
      );
    }
    if (stat.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else if (stat.isFile()) {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function writeJournalDurable(
  journalPath: string,
  journal: RestoreJournal,
): Promise<void> {
  const tmpPath = `${journalPath}.tmp-${crypto.randomBytes(6).toString("hex")}`;
  await fs.mkdir(path.dirname(journalPath), { recursive: true });
  const fh = await fs.open(tmpPath, "w");
  try {
    await fh.writeFile(JSON.stringify(journal, null, 2), "utf8");
    await fh.sync();
  } finally {
    await fh.close();
  }
  await fs.rename(tmpPath, journalPath);
  // Best-effort parent directory sync (supported on POSIX; Windows NTFS may reject directory fsync with EPERM/EINVAL)
  try {
    const dirFh = await fs.open(path.dirname(journalPath), "r");
    try {
      await dirFh.sync();
    } finally {
      await dirFh.close();
    }
  } catch {
    // Platform does not support directory fsync
  }
}

async function verifyMediaAgainstManifest(
  mediaDir: string,
  manifest: BackupManifest,
): Promise<{ ok: boolean; reason?: string }> {
  if (!(await pathExists(mediaDir))) {
    return { ok: false, reason: "Thư mục media không tồn tại." };
  }
  const actualFiles: string[] = [];
  await walkMediaFiles(mediaDir, mediaDir, actualFiles);
  actualFiles.sort();

  const expectedMap = new Map(
    manifest.files
      .filter((f) => f.relativePath.startsWith("media/"))
      .map((m) => [m.relativePath.slice("media/".length), m]),
  );
  if (actualFiles.length !== expectedMap.size) {
    return { ok: false, reason: "Số lượng tệp media không khớp manifest." };
  }
  for (const rel of actualFiles) {
    const expected = expectedMap.get(rel);
    if (!expected) {
      return {
        ok: false,
        reason: `Phát hiện tệp media ngoài manifest: ${rel}`,
      };
    }
    const { sha256, sizeBytes } = await sha256File(path.join(mediaDir, rel));
    if (sizeBytes !== expected.sizeBytes || sha256 !== expected.sha256) {
      return { ok: false, reason: `Checksum tệp media không khớp: ${rel}` };
    }
  }
  return { ok: true };
}

async function verifyDbAgainstManifest(
  dbFilePath: string,
  manifest: BackupManifest,
  expectedGenerationId: string,
): Promise<boolean> {
  if (
    !isValidGenerationId(manifest.generationId) ||
    manifest.generationId !== expectedGenerationId
  ) {
    return false;
  }
  if (!(await pathExists(dbFilePath))) {
    return false;
  }
  const dbEntry = manifest.files.find(
    (f) => f.relativePath === "database.sqlite",
  );
  if (!dbEntry) {
    return false;
  }
  const { sha256, sizeBytes } = await sha256File(dbFilePath);
  return sha256 === dbEntry.sha256 && sizeBytes === dbEntry.sizeBytes;
}

async function runPostValidation(client: Client): Promise<void> {
  const integrityRes = await client.execute("PRAGMA integrity_check");
  const integrityVal = String(integrityRes.rows[0]?.[0] ?? "").toLowerCase();
  if (integrityVal !== "ok") {
    throw new RestoreServiceError(
      "POST_VALIDATE_FAILED",
      "Kiểm tra toàn vẹn cơ sở dữ liệu sau khôi phục thất bại.",
      500,
    );
  }

  const fkRes = await client.execute("PRAGMA foreign_key_check");
  if (fkRes.rows.length > 0) {
    throw new RestoreServiceError(
      "POST_VALIDATE_FAILED",
      "Kiểm tra khóa ngoại cơ sở dữ liệu sau khôi phục thất bại.",
      500,
    );
  }

  const ftsExists = await client.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='properties_fts'",
  );
  if (ftsExists.rows.length > 0) {
    try {
      await client.execute(
        "INSERT INTO properties_fts(properties_fts) VALUES('integrity-check')",
      );
    } catch {
      try {
        await client.execute(
          "INSERT INTO properties_fts(properties_fts) VALUES('rebuild')",
        );
        await client.execute(
          "INSERT INTO properties_fts(properties_fts) VALUES('integrity-check')",
        );
      } catch (rebuildErr) {
        throw new RestoreServiceError(
          "POST_VALIDATE_FAILED",
          "Chỉ mục tìm kiếm toàn văn properties_fts bị hỏng và không thể tái tạo.",
          500,
          { cause: rebuildErr },
        );
      }
    }
  }
}

async function cleanupPaths(
  pathsToRemove: Array<string | null | undefined>,
): Promise<string | undefined> {
  const errors: string[] = [];
  for (const p of pathsToRemove) {
    if (!p) continue;
    try {
      await fs.rm(p, { recursive: true, force: true });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  return errors.length > 0 ? errors.join("; ") : undefined;
}

export class RestoreService {
  private readonly backupService = new BackupService();

  /**
   * Phase 1-4 (in-process): Validates backup, creates safetyBackupPath, stages DB/media,
   * writes STAGING_VALIDATED, and checkpoints WAL. Caller must then exit the process holding
   * SQLite handles so the next process / worker can call recoverPendingRestore({ applyStagedRestore: true }).
   */
  async prepareRestore(options: RestoreOptions): Promise<RestoreResult> {
    let lockHandle: ReturnType<typeof appMaintenanceLock.acquire> | null = null;
    try {
      lockHandle = appMaintenanceLock.acquire("RESTORE");
    } catch (err) {
      throw new RestoreServiceError(
        "OPERATION_IN_PROGRESS",
        "Hệ thống đang thực hiện tác vụ bảo trì khác.",
        409,
        { cause: err },
      );
    }

    const restoreId = crypto.randomUUID();
    const trustedDir = path.resolve(options.trustedDataDir);
    const dbPath = path.resolve(options.databasePath);
    const mediaDir = path.resolve(options.mediaStorageDir);
    const journalPath = path.join(trustedDir, JOURNAL_FILENAME);

    let journal: RestoreJournal = {
      restoreId,
      state: "RESTORE_INTENT",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir: trustedDir,
      safetyBackupPath: null,
      dbStagingDir: null,
      mediaStagingDir: null,
      dbPrevPath: null,
      mediaPrevDir: null,
      originalGenerationId: null,
      restoredGenerationId: null,
    };

    const advanceJournal = async (
      state: RestoreJournalState,
      patch?: Partial<RestoreJournal>,
    ): Promise<void> => {
      journal = {
        ...journal,
        ...patch,
        state,
        updatedAt: new Date().toISOString(),
      };
      await writeJournalDurable(journalPath, journal);
      if (options.onJournalState) {
        await options.onJournalState(state, journal);
      }
    };

    try {
      const manifest = await this.validateBackupPackage(
        options.backupDir,
        options.expectedSchemaVersion,
      );
      await advanceJournal("RESTORE_INTENT");

      const safetyBackupPath = path.join(
        path.dirname(trustedDir),
        `.restore-safety-${restoreId}`,
      );
      let safetyResult;
      try {
        safetyResult = await this.backupService.createBackup({
          destinationDir: safetyBackupPath,
          client: options.client,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
          trustedDataDir: trustedDir,
          schemaVersion: manifest.schemaVersion,
          internalLockAlreadyHeld: true,
        });
      } catch (err) {
        const cleanupError = await cleanupPaths([
          safetyBackupPath,
          journalPath,
        ]);
        throw new RestoreServiceError(
          "SAFETY_BACKUP_FAILED",
          "Không thể tạo bản sao lưu an toàn trước khi khôi phục.",
          500,
          { cause: err, cleanupError },
        );
      }

      try {
        await this.validateBackupPackage(
          safetyBackupPath,
          options.expectedSchemaVersion,
        );
      } catch (err) {
        throw new RestoreServiceError(
          "SAFETY_BACKUP_VALIDATION_FAILED",
          "Bản sao lưu an toàn không vượt qua kiểm tra tính toàn vẹn.",
          500,
          { cause: err },
        );
      }

      await advanceJournal("PRE_RESTORE_BACKUP_READY", {
        safetyBackupPath,
        originalGenerationId: safetyResult.generationId,
      });

      await options.onStageStart?.();

      const dbStagingDir = path.join(
        path.dirname(dbPath),
        `.restore-db-staging-${restoreId}`,
      );
      const mediaStagingDir = path.join(
        path.dirname(mediaDir),
        `.restore-media-staging-${restoreId}`,
      );
      await fs.mkdir(dbStagingDir, { recursive: true });
      await fs.mkdir(mediaStagingDir, { recursive: true });

      const stagedDbPath = path.join(dbStagingDir, "database.sqlite");
      await fs.copyFile(
        path.join(path.resolve(options.backupDir), "database.sqlite"),
        stagedDbPath,
      );
      await fs.copyFile(
        path.join(path.resolve(options.backupDir), "manifest.json"),
        path.join(dbStagingDir, "manifest.json"),
      );
      await copyDirRecursive(
        path.join(path.resolve(options.backupDir), "media"),
        mediaStagingDir,
      );

      await advanceJournal("STAGING_VALIDATED", {
        dbStagingDir,
        mediaStagingDir,
        restoredGenerationId: manifest.generationId,
      });

      const cpRes = await options.client.execute(
        "PRAGMA wal_checkpoint(TRUNCATE)",
      );
      const busy = Number(cpRes.rows[0]?.[0] ?? 0);
      const logFrames = Number(cpRes.rows[0]?.[1] ?? 0);
      const checkpointed = Number(cpRes.rows[0]?.[2] ?? 0);
      if (busy !== 0 || logFrames !== checkpointed) {
        const cleanupError = await cleanupPaths([
          dbStagingDir,
          mediaStagingDir,
          safetyBackupPath,
          journalPath,
        ]);
        throw new RestoreServiceError(
          "CHECKPOINT_BUSY",
          "Cơ sở dữ liệu đang bận, không thể checkpoint WAL để khôi phục.",
          409,
          { cleanupError },
        );
      }

      return {
        restoreId,
        restoredGenerationId: manifest.generationId,
        originalGenerationId: safetyResult.generationId,
        schemaVersion: manifest.schemaVersion,
        mediaFileCount: manifest.files.filter((f) =>
          f.relativePath.startsWith("media/"),
        ).length,
      };
    } catch (err) {
      if (err instanceof RestoreServiceError) {
        throw err;
      }
      throw new RestoreServiceError(
        "RESTORE_IO_FAILED",
        "Lỗi hệ thống tệp trong quá trình chuẩn bị khôi phục dữ liệu.",
        500,
        { cause: err },
      );
    } finally {
      if (lockHandle !== null) {
        try {
          appMaintenanceLock.release(lockHandle.token);
        } catch {
          // ignore
        }
      }
    }
  }

  async validateBackupPackage(
    backupDir: string,
    expectedSchemaVersion?: string,
  ): Promise<BackupManifest> {
    const resolvedDir = path.resolve(backupDir);
    if (!(await pathExists(resolvedDir))) {
      throw new RestoreServiceError(
        "INVALID_DESTINATION",
        "Thư mục sao lưu không tồn tại.",
        400,
      );
    }
    await assertNoSymlink(resolvedDir);
    const stat = await fs.lstat(resolvedDir);
    if (!stat.isDirectory()) {
      throw new RestoreServiceError(
        "INVALID_DESTINATION",
        "Đường dẫn sao lưu phải là thư mục.",
        400,
      );
    }

    const manifestPath = path.join(resolvedDir, "manifest.json");
    if (!(await pathExists(manifestPath))) {
      throw new RestoreServiceError(
        "INVALID_MANIFEST",
        "Thiếu tệp manifest.json trong gói sao lưu.",
        400,
      );
    }
    await assertNoSymlink(manifestPath);

    let rawManifest: unknown;
    try {
      rawManifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    } catch (err) {
      throw new RestoreServiceError(
        "INVALID_MANIFEST",
        "manifest.json không đúng định dạng JSON.",
        400,
        {
          cause: err,
        },
      );
    }

    if (
      typeof rawManifest === "object" &&
      rawManifest !== null &&
      "backupFormatVersion" in rawManifest &&
      (rawManifest as { backupFormatVersion: unknown }).backupFormatVersion !==
        BACKUP_FORMAT_VERSION
    ) {
      throw new RestoreServiceError(
        "INCOMPATIBLE_VERSION",
        "Phiên bản định dạng sao lưu không được hỗ trợ.",
        422,
      );
    }

    let manifest: BackupManifest;
    try {
      manifest = parseBackupManifest(rawManifest);
    } catch (err) {
      if (err instanceof BackupManifestError) {
        throw new RestoreServiceError("INVALID_MANIFEST", err.message, 400, {
          cause: err,
        });
      }
      throw new RestoreServiceError(
        "INVALID_MANIFEST",
        "manifest.json không hợp lệ.",
        400,
        { cause: err },
      );
    }

    if (
      expectedSchemaVersion &&
      manifest.schemaVersion !== expectedSchemaVersion
    ) {
      throw new RestoreServiceError(
        "INCOMPATIBLE_VERSION",
        "Phiên bản schema của bản sao lưu không tương thích.",
        422,
      );
    }

    const dbEntry = manifest.files.find(
      (f) => f.relativePath === "database.sqlite",
    );
    if (!dbEntry) {
      throw new RestoreServiceError(
        "INVALID_MANIFEST",
        "Thiếu mục database.sqlite trong manifest.json.",
        400,
      );
    }
    const dbFile = path.join(resolvedDir, dbEntry.relativePath);
    if (!(await pathExists(dbFile))) {
      throw new RestoreServiceError(
        "INVALID_MANIFEST",
        "Thiếu tệp cơ sở dữ liệu trong gói sao lưu.",
        400,
      );
    }
    await assertNoSymlink(dbFile);
    const dbDigest = await sha256File(dbFile);
    if (
      dbDigest.sha256 !== dbEntry.sha256 ||
      dbDigest.sizeBytes !== dbEntry.sizeBytes
    ) {
      throw new RestoreServiceError(
        "CHECKSUM_MISMATCH",
        "Checksum hoặc kích thước cơ sở dữ liệu không khớp manifest.",
        422,
      );
    }

    const mediaDir = path.join(resolvedDir, "media");
    if (!(await pathExists(mediaDir))) {
      throw new RestoreServiceError(
        "MEDIA_INVENTORY_MISMATCH",
        "Thiếu thư mục media trong gói sao lưu.",
        422,
      );
    }
    await assertNoSymlink(mediaDir);

    const actualMedia: string[] = [];
    await walkMediaFiles(mediaDir, mediaDir, actualMedia);
    const expectedMap = new Map(
      manifest.files
        .filter((f) => f.relativePath.startsWith("media/"))
        .map((m) => [m.relativePath.slice("media/".length), m]),
    );

    if (actualMedia.length !== expectedMap.size) {
      throw new RestoreServiceError(
        "MEDIA_INVENTORY_MISMATCH",
        "Danh sách tệp media không khớp với manifest.",
        422,
      );
    }

    for (const rel of actualMedia) {
      const expected = expectedMap.get(rel);
      if (!expected) {
        throw new RestoreServiceError(
          "MEDIA_INVENTORY_MISMATCH",
          "Phát hiện tệp media ngoài danh sách manifest.",
          422,
        );
      }
      const { sha256, sizeBytes } = await sha256File(path.join(mediaDir, rel));
      if (sha256 !== expected.sha256 || sizeBytes !== expected.sizeBytes) {
        throw new RestoreServiceError(
          "CHECKSUM_MISMATCH",
          "Checksum tệp media không khớp manifest.",
          422,
        );
      }
    }

    return manifest;
  }

  async restore(options: RestoreOptions): Promise<RestoreResult> {
    let lockHandle: ReturnType<typeof appMaintenanceLock.acquire> | null = null;
    try {
      lockHandle = appMaintenanceLock.acquire("RESTORE");
    } catch (err) {
      throw new RestoreServiceError(
        "OPERATION_IN_PROGRESS",
        "Hệ thống đang thực hiện tác vụ bảo trì khác.",
        409,
        { cause: err },
      );
    }

    const restoreId = crypto.randomUUID();
    const trustedDir = path.resolve(options.trustedDataDir);
    const dbPath = path.resolve(options.databasePath);
    const mediaDir = path.resolve(options.mediaStorageDir);
    const journalPath = path.join(trustedDir, JOURNAL_FILENAME);

    let journal: RestoreJournal = {
      restoreId,
      state: "RESTORE_INTENT",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      databasePath: dbPath,
      mediaStorageDir: mediaDir,
      trustedDataDir: trustedDir,
      safetyBackupPath: null,
      dbStagingDir: null,
      mediaStagingDir: null,
      dbPrevPath: null,
      mediaPrevDir: null,
      originalGenerationId: null,
      restoredGenerationId: null,
    };

    const advanceJournal = async (
      state: RestoreJournalState,
      patch?: Partial<RestoreJournal>,
    ): Promise<void> => {
      journal = {
        ...journal,
        ...patch,
        state,
        updatedAt: new Date().toISOString(),
      };
      await writeJournalDurable(journalPath, journal);
      if (options.onJournalState) {
        await options.onJournalState(state, journal);
      }
    };

    try {
      // Phase 1: Pre-mutation validation (active DB & media untouched)
      const manifest = await this.validateBackupPackage(
        options.backupDir,
        options.expectedSchemaVersion,
      );

      // Phase 2: Journal RESTORE_INTENT + Pre-restore safety backup
      await advanceJournal("RESTORE_INTENT");

      const safetyBackupPath = path.join(
        path.dirname(trustedDir),
        `.restore-safety-${restoreId}`,
      );
      let safetyResult;
      try {
        safetyResult = await this.backupService.createBackup({
          destinationDir: safetyBackupPath,
          client: options.client,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
          trustedDataDir: trustedDir,
          schemaVersion: manifest.schemaVersion,
          internalLockAlreadyHeld: true,
        });
      } catch (err) {
        const cleanupError = await cleanupPaths([
          safetyBackupPath,
          journalPath,
        ]);
        throw new RestoreServiceError(
          "SAFETY_BACKUP_FAILED",
          "Không thể tạo bản sao lưu an toàn trước khi khôi phục.",
          500,
          { cause: err, cleanupError },
        );
      }

      try {
        await this.validateBackupPackage(
          safetyBackupPath,
          options.expectedSchemaVersion,
        );
      } catch (err) {
        throw new RestoreServiceError(
          "SAFETY_BACKUP_VALIDATION_FAILED",
          "Bản sao lưu an toàn không vượt qua kiểm tra tính toàn vẹn.",
          500,
          { cause: err },
        );
      }

      await advanceJournal("PRE_RESTORE_BACKUP_READY", {
        safetyBackupPath,
        originalGenerationId: safetyResult.generationId,
      });

      // Phase 3: Stage restored DB on DB volume and restored media on media volume
      const dbStagingDir = path.join(
        path.dirname(dbPath),
        `.restore-db-staging-${restoreId}`,
      );
      const mediaStagingDir = path.join(
        path.dirname(mediaDir),
        `.restore-media-staging-${restoreId}`,
      );
      await fs.mkdir(dbStagingDir, { recursive: true });
      await fs.mkdir(mediaStagingDir, { recursive: true });

      const stagedDbPath = path.join(dbStagingDir, "database.sqlite");
      await fs.copyFile(
        path.join(path.resolve(options.backupDir), "database.sqlite"),
        stagedDbPath,
      );
      await fs.copyFile(
        path.join(path.resolve(options.backupDir), "manifest.json"),
        path.join(dbStagingDir, "manifest.json"),
      );
      await copyDirRecursive(
        path.join(path.resolve(options.backupDir), "media"),
        mediaStagingDir,
      );

      await advanceJournal("STAGING_VALIDATED", {
        dbStagingDir,
        mediaStagingDir,
        restoredGenerationId: manifest.generationId,
      });

      // Phase 4: 10-Step SQLite WAL/SHM Safety Sequence
      const cpRes = await options.client.execute(
        "PRAGMA wal_checkpoint(TRUNCATE)",
      );
      const busy = Number(cpRes.rows[0]?.[0] ?? 0);
      const logFrames = Number(cpRes.rows[0]?.[1] ?? 0);
      const checkpointed = Number(cpRes.rows[0]?.[2] ?? 0);
      if (busy !== 0 || logFrames !== checkpointed) {
        const cleanupError = await cleanupPaths([
          dbStagingDir,
          mediaStagingDir,
          safetyBackupPath,
          journalPath,
        ]);
        throw new RestoreServiceError(
          "CHECKPOINT_BUSY",
          "Cơ sở dữ liệu đang bận, không thể checkpoint WAL để khôi phục.",
          409,
          { cleanupError },
        );
      }

      if (options.closeClient) {
        await options.closeClient();
      } else {
        options.client.close();
      }

      // Phase 5: Replace DB (.prev swap)
      const dbPrevPath = `${dbPath}.prev-${restoreId}`;
      await advanceJournal("DB_REPLACE_IN_PROGRESS", { dbPrevPath });

      if (await pathExists(dbPath)) {
        await fs.rename(dbPath, dbPrevPath);
      }
      for (const suffix of ["-wal", "-shm"]) {
        const sidecar = `${dbPath}${suffix}`;
        if (await pathExists(sidecar)) {
          await fs.rename(sidecar, `${dbPrevPath}${suffix}`);
        }
      }
      await fs.rename(stagedDbPath, dbPath);
      await advanceJournal("DB_REPLACED");

      // Phase 6: Replace Media (.prev swap)
      const mediaPrevDir = `${mediaDir}.prev-${restoreId}`;
      await advanceJournal("MEDIA_REPLACE_IN_PROGRESS", { mediaPrevDir });

      if (await pathExists(mediaDir)) {
        await fs.rename(mediaDir, mediaPrevDir);
      }
      await fs.rename(mediaStagingDir, mediaDir);
      await advanceJournal("MEDIA_REPLACED");

      // Phase 7: Reopen DB & Post-Validate
      let activeClient: Client;
      if (options.reopenClient) {
        activeClient = await options.reopenClient();
      } else {
        activeClient = (await createSqliteConnection(dbPath)).client;
      }

      try {
        await runPostValidation(activeClient);
      } catch (valErr) {
        try {
          activeClient.close();
        } catch {
          // ignore
        }
        // Automatic rollback on post-validation failure
        await this.recoverPendingRestore({
          trustedDataDir: trustedDir,
          databasePath: dbPath,
          mediaStorageDir: mediaDir,
        });
        throw valErr;
      }

      await advanceJournal("POST_VALIDATE_OK");

      // Phase 8: Persist COMPLETED durably BEFORE deleting rollback sources
      await advanceJournal("COMPLETED");

      const cleanupWarning = await cleanupPaths([
        dbPrevPath,
        `${dbPrevPath}-wal`,
        `${dbPrevPath}-shm`,
        mediaPrevDir,
        dbStagingDir,
        safetyBackupPath,
        journalPath,
      ]);

      return {
        restoreId,
        restoredGenerationId: manifest.generationId,
        originalGenerationId: safetyResult.generationId,
        schemaVersion: manifest.schemaVersion,
        mediaFileCount: manifest.files.filter((f) =>
          f.relativePath.startsWith("media/"),
        ).length,
        ...(cleanupWarning ? { cleanupWarning } : {}),
      };
    } catch (err) {
      if (err instanceof RestoreServiceError) {
        throw err;
      }
      throw new RestoreServiceError(
        "RESTORE_IO_FAILED",
        "Lỗi hệ thống tệp trong quá trình khôi phục dữ liệu.",
        500,
        { cause: err },
      );
    } finally {
      if (lockHandle !== null) {
        try {
          appMaintenanceLock.release(lockHandle.token);
        } catch {
          // ignore if already released
        }
      }
    }
  }

  async recoverPendingRestore(
    options: RecoveryOptions,
  ): Promise<RecoveryResult> {
    const trustedDir = path.resolve(options.trustedDataDir);
    const dbPath = path.resolve(options.databasePath);
    const mediaDir = path.resolve(options.mediaStorageDir);
    const journalPath = path.join(trustedDir, JOURNAL_FILENAME);

    if (!(await pathExists(journalPath))) {
      return { recovered: false, finalState: null, action: "NONE" };
    }

    let journal: RestoreJournal;
    try {
      const raw = await fs.readFile(journalPath, "utf8");
      const parsed = restoreJournalSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? "Invalid journal schema",
        );
      }
      journal = parsed.data;
    } catch (err) {
      throw new RestoreServiceError(
        "RECOVERY_REQUIRED",
        "Tệp nhật ký khôi phục bị hỏng; cần can thiệp thủ công.",
        503,
        { cause: err },
      );
    }

    validateJournalSemantics(journal, { trustedDir, dbPath, mediaDir });

    const writeState = async (
      state: RestoreJournalState,
      patch?: Partial<RestoreJournal>,
    ) => {
      journal = {
        ...journal,
        ...patch,
        state,
        updatedAt: new Date().toISOString(),
      };
      await writeJournalDurable(journalPath, journal);
      if (options.onJournalState) {
        await options.onJournalState(state, journal);
      }
    };

    switch (journal.state) {
      case "RECOVERY_REQUIRED":
        throw new RestoreServiceError(
          "RECOVERY_REQUIRED",
          "Hệ thống đang ở trạng thái RECOVERY_REQUIRED; các thao tác ghi bị chặn.",
          503,
        );

      case "RESTORE_INTENT":
      case "PRE_RESTORE_BACKUP_READY": {
        await cleanupPaths([
          journal.dbStagingDir,
          journal.mediaStagingDir,
          journal.safetyBackupPath,
          journalPath,
        ]);
        return { recovered: true, finalState: null, action: "ABORTED_CLEANUP" };
      }

      case "STAGING_VALIDATED": {
        if (!options.applyStagedRestore) {
          await cleanupPaths([
            journal.dbStagingDir,
            journal.mediaStagingDir,
            journal.safetyBackupPath,
            journalPath,
          ]);
          return {
            recovered: true,
            finalState: null,
            action: "ABORTED_CLEANUP",
          };
        }

        if (
          !journal.dbStagingDir ||
          !journal.mediaStagingDir ||
          !journal.safetyBackupPath ||
          !journal.restoredGenerationId
        ) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "STAGING_VALIDATED missing required paths",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Thiếu thông tin staging để thực hiện khôi phục.",
            503,
          );
        }

        const stagedDbPath = path.join(journal.dbStagingDir, "database.sqlite");
        const dbPrevPath = `${dbPath}.prev-${journal.restoreId}`;
        await writeState("DB_REPLACE_IN_PROGRESS", { dbPrevPath });

        if (await pathExists(dbPath)) {
          await fs.rename(dbPath, dbPrevPath);
        }
        for (const suffix of ["-wal", "-shm"]) {
          const sidecar = `${dbPath}${suffix}`;
          if (await pathExists(sidecar)) {
            await fs.rename(sidecar, `${dbPrevPath}${suffix}`);
          }
        }
        await fs.rename(stagedDbPath, dbPath);
        await writeState("DB_REPLACED");

        const mediaPrevDir = `${mediaDir}.prev-${journal.restoreId}`;
        await writeState("MEDIA_REPLACE_IN_PROGRESS", { mediaPrevDir });
        if (await pathExists(mediaDir)) {
          await fs.rename(mediaDir, mediaPrevDir);
        }
        await fs.rename(journal.mediaStagingDir, mediaDir);
        await writeState("MEDIA_REPLACED");

        const activeConn = await createSqliteConnection(dbPath);
        try {
          await runPostValidation(activeConn.client);
        } catch (valErr) {
          try {
            activeConn.client.close();
          } catch {
            // ignore
          }
          await this.recoverPendingRestore({
            trustedDataDir: trustedDir,
            databasePath: dbPath,
            mediaStorageDir: mediaDir,
          });
          throw valErr;
        }
        activeConn.client.close();

        await writeState("POST_VALIDATE_OK");
        await writeState("COMPLETED");
        await cleanupPaths([
          dbPrevPath,
          `${dbPrevPath}-wal`,
          `${dbPrevPath}-shm`,
          mediaPrevDir,
          journal.dbStagingDir,
          journal.safetyBackupPath,
          journalPath,
        ]);
        return {
          recovered: true,
          finalState: "COMPLETED",
          action: "FINALIZED_CLEANUP",
        };
      }

      case "POST_VALIDATE_OK": {
        if (!journal.dbStagingDir || !journal.restoredGenerationId) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary:
              "POST_VALIDATE_OK missing dbStagingDir or restoredGenerationId",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Thiếu thông tin manifest khôi phục ở trạng thái POST_VALIDATE_OK.",
            503,
          );
        }
        const stagedManifestPath = path.join(
          journal.dbStagingDir,
          "manifest.json",
        );
        if (!(await pathExists(stagedManifestPath))) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "POST_VALIDATE_OK missing staged manifest.json",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Thiếu manifest.json của bản khôi phục ở trạng thái POST_VALIDATE_OK.",
            503,
          );
        }
        let stagedManifest: BackupManifest;
        try {
          stagedManifest = parseBackupManifest(
            JSON.parse(await fs.readFile(stagedManifestPath, "utf8")),
          );
        } catch (err) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "POST_VALIDATE_OK invalid staged manifest.json",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Manifest bản khôi phục không hợp lệ ở trạng thái POST_VALIDATE_OK.",
            503,
            { cause: err },
          );
        }
        if (stagedManifest.generationId !== journal.restoredGenerationId) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "POST_VALIDATE_OK generationId mismatch",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Generation ID không khớp giữa nhật ký và manifest bản khôi phục.",
            503,
          );
        }
        const dbOk = await verifyDbAgainstManifest(
          dbPath,
          stagedManifest,
          journal.restoredGenerationId,
        );
        const mediaOk = await verifyMediaAgainstManifest(
          mediaDir,
          stagedManifest,
        );
        if (!dbOk || !mediaOk.ok) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: !dbOk
              ? "Active DB checksum/generation mismatch at POST_VALIDATE_OK"
              : `Active media mismatch at POST_VALIDATE_OK: ${mediaOk.reason ?? "unknown"}`,
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Dữ liệu đang hoạt động không khớp bản khôi phục ở trạng thái POST_VALIDATE_OK.",
            503,
          );
        }

        await writeState("COMPLETED");
        await cleanupPaths([
          journal.dbPrevPath,
          journal.dbPrevPath ? `${journal.dbPrevPath}-wal` : null,
          journal.dbPrevPath ? `${journal.dbPrevPath}-shm` : null,
          journal.mediaPrevDir,
          journal.dbStagingDir,
          journal.safetyBackupPath,
          journalPath,
        ]);
        return {
          recovered: true,
          finalState: "COMPLETED",
          action: "FINALIZED_CLEANUP",
        };
      }

      case "COMPLETED":
      case "ROLLBACK_COMPLETED": {
        await cleanupPaths([
          journal.dbPrevPath,
          journal.dbPrevPath ? `${journal.dbPrevPath}-wal` : null,
          journal.dbPrevPath ? `${journal.dbPrevPath}-shm` : null,
          journal.mediaPrevDir,
          journal.dbStagingDir,
          journal.mediaStagingDir,
          journal.safetyBackupPath,
          journalPath,
        ]);
        return {
          recovered: true,
          finalState: journal.state,
          action: "FINALIZED_CLEANUP",
        };
      }

      case "DB_REPLACE_IN_PROGRESS":
      case "DB_REPLACED":
      case "MEDIA_REPLACE_IN_PROGRESS":
      case "MEDIA_REPLACED":
      case "ROLLBACK_IN_PROGRESS": {
        await writeState("ROLLBACK_IN_PROGRESS");

        // Load authoritative original manifest from safetyBackupPath
        if (
          !journal.safetyBackupPath ||
          !(await pathExists(
            path.join(journal.safetyBackupPath, "manifest.json"),
          ))
        ) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "Missing safetyBackupPath manifest",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Thiếu bản sao lưu an toàn để khôi phục.",
            503,
          );
        }

        let safetyManifest: BackupManifest;
        try {
          safetyManifest = parseBackupManifest(
            JSON.parse(
              await fs.readFile(
                path.join(journal.safetyBackupPath, "manifest.json"),
                "utf8",
              ),
            ),
          );
        } catch (err) {
          await writeState("RECOVERY_REQUIRED", {
            errorSummary: "Invalid safetyBackupPath manifest",
          });
          throw new RestoreServiceError(
            "RECOVERY_REQUIRED",
            "Manifest bản sao lưu an toàn không hợp lệ.",
            503,
            {
              cause: err,
            },
          );
        }

        const origGen = safetyManifest.generationId;

        // 1. Recover DB: check active -> .prev -> safetyBackupPath
        const activeDbValid = await verifyDbAgainstManifest(
          dbPath,
          safetyManifest,
          origGen,
        );
        if (!activeDbValid) {
          const prevDbValid =
            journal.dbPrevPath !== null &&
            (await verifyDbAgainstManifest(
              journal.dbPrevPath,
              safetyManifest,
              origGen,
            ));
          if (prevDbValid && journal.dbPrevPath) {
            await cleanupPaths([dbPath, `${dbPath}-wal`, `${dbPath}-shm`]);
            await fs.rename(journal.dbPrevPath, dbPath);
          } else {
            const safetyDbPath = path.join(
              journal.safetyBackupPath,
              "database.sqlite",
            );
            const safetyDbValid = await verifyDbAgainstManifest(
              safetyDbPath,
              safetyManifest,
              origGen,
            );
            if (!safetyDbValid) {
              await writeState("RECOVERY_REQUIRED", {
                errorSummary: "Both .prev and safety DB invalid",
              });
              throw new RestoreServiceError(
                "RECOVERY_REQUIRED",
                "Không thể xác minh cơ sở dữ liệu gốc từ .prev hoặc bản sao lưu an toàn.",
                503,
              );
            }
            await cleanupPaths([dbPath, `${dbPath}-wal`, `${dbPath}-shm`]);
            await fs.copyFile(safetyDbPath, dbPath);
          }
        }

        // 2. Recover Media: check active -> .prev -> safetyBackupPath
        const activeMediaCheck = await verifyMediaAgainstManifest(
          mediaDir,
          safetyManifest,
        );
        if (!activeMediaCheck.ok) {
          const prevMediaCheck =
            journal.mediaPrevDir !== null
              ? await verifyMediaAgainstManifest(
                  journal.mediaPrevDir,
                  safetyManifest,
                )
              : { ok: false };
          if (prevMediaCheck.ok && journal.mediaPrevDir) {
            await cleanupPaths([mediaDir]);
            await fs.rename(journal.mediaPrevDir, mediaDir);
          } else {
            const safetyMediaDir = path.join(journal.safetyBackupPath, "media");
            const safetyMediaCheck = await verifyMediaAgainstManifest(
              safetyMediaDir,
              safetyManifest,
            );
            if (!safetyMediaCheck.ok) {
              await writeState("RECOVERY_REQUIRED", {
                errorSummary: "Both .prev and safety media invalid",
              });
              throw new RestoreServiceError(
                "RECOVERY_REQUIRED",
                "Không thể xác minh thư mục media gốc từ .prev hoặc bản sao lưu an toàn.",
                503,
              );
            }
            await cleanupPaths([mediaDir]);
            await copyDirRecursive(safetyMediaDir, mediaDir);
          }
        }

        await writeState("ROLLBACK_COMPLETED");
        await cleanupPaths([
          journal.dbPrevPath,
          journal.dbPrevPath ? `${journal.dbPrevPath}-wal` : null,
          journal.dbPrevPath ? `${journal.dbPrevPath}-shm` : null,
          journal.mediaPrevDir,
          journal.dbStagingDir,
          journal.mediaStagingDir,
          journal.safetyBackupPath,
          journalPath,
        ]);

        return {
          recovered: true,
          finalState: "ROLLBACK_COMPLETED",
          action: "ROLLED_BACK",
        };
      }
    }
  }
}

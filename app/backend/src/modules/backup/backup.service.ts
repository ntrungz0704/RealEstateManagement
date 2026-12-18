import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Client } from "@libsql/client";
import { appMaintenanceLock, MaintenanceLockError } from "./backup.lock.js";
import {
  BACKUP_FORMAT_VERSION,
  BackupManifestError,
  createGenerationId,
  normalizeManifestRelativePath,
  parseBackupManifest,
  type BackupManifestFileEntry,
} from "./backup.manifest.js";

export type BackupErrorCode =
  | "OPERATION_IN_PROGRESS"
  | "INVALID_DESTINATION"
  | "DESTINATION_EXISTS"
  | "CHECKPOINT_BUSY"
  | "UNSUPPORTED_DATABASE_OPERATION"
  | "DATABASE_SNAPSHOT_FAILED"
  | "MEDIA_COPY_FAILED"
  | "CHECKSUM_MISMATCH"
  | "INVALID_MANIFEST"
  | "UNSAFE_BACKUP_PATH"
  | "BACKUP_FINALIZATION_FAILED";

export class BackupServiceError extends Error {
  public cleanupError?: string;

  constructor(
    public readonly code: BackupErrorCode,
    message: string,
    public readonly statusCode: number = 500,
    options?: { cause?: unknown; cleanupError?: string },
  ) {
    super(
      message,
      options?.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "BackupServiceError";
    if (options?.cleanupError) this.cleanupError = options.cleanupError;
  }
}

export interface CreateBackupOptions {
  destinationDir: string;
  client: Client;
  databasePath: string;
  mediaStorageDir: string;
  trustedDataDir: string;
  schemaVersion: string;
  appVersion?: string;
  /** Internal: true when RestoreService already holds appMaintenanceLock("RESTORE"). */
  internalLockAlreadyHeld?: boolean;
}

export interface CreateBackupResult {
  destinationDir: string;
  generationId: string;
  databaseChecksum: string;
  mediaFileCount: number;
  totalBackupSizeBytes: number;
  manifestPath: string;
  createdAt: string;
}

async function computeFileSha256AndSize(
  filePath: string,
): Promise<{ sha256: string; sizeBytes: number }> {
  const buf = await fs.readFile(filePath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return { sha256, sizeBytes: buf.byteLength };
}

function isSubPathOrEqual(candidate: string, parent: string): boolean {
  const rel = path.relative(parent, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export class BackupService {
  async createBackup(
    options: CreateBackupOptions,
  ): Promise<CreateBackupResult> {
    let lockHandle: ReturnType<typeof appMaintenanceLock.acquire> | null = null;
    if (!options.internalLockAlreadyHeld) {
      try {
        lockHandle = appMaintenanceLock.acquire("BACKUP");
      } catch (err) {
        if (err instanceof MaintenanceLockError) {
          throw new BackupServiceError(
            "OPERATION_IN_PROGRESS",
            err.message,
            409,
          );
        }
        throw err;
      }
    }

    let stagingDir: string | null = null;
    try {
      if (!options.schemaVersion || !options.schemaVersion.trim()) {
        throw new BackupServiceError(
          "INVALID_MANIFEST",
          "Thiếu schemaVersion hợp lệ.",
          400,
        );
      }

      const rawDest = options.destinationDir?.trim();
      if (!rawDest) {
        throw new BackupServiceError(
          "INVALID_DESTINATION",
          "Đường dẫn sao lưu không được để trống.",
          400,
        );
      }
      const destLexical = path.resolve(rawDest);
      const destParent = path.dirname(destLexical);
      let destParentReal: string;
      try {
        const parsedRoot = path.parse(destParent).root;
        const relFromRoot = path.relative(parsedRoot, destParent);
        let cursor = parsedRoot;
        for (const seg of relFromRoot.split(path.sep).filter(Boolean)) {
          cursor = path.join(cursor, seg);
          const st = await fs.lstat(cursor);
          if (st.isSymbolicLink()) {
            throw new BackupServiceError(
              "UNSAFE_BACKUP_PATH",
              "Đường dẫn đích chứa thư mục cha/tổ tiên là symlink.",
              400,
            );
          }
        }
        destParentReal = await fs.realpath(destParent);
      } catch (err) {
        if (err instanceof BackupServiceError) throw err;
        throw new BackupServiceError(
          "INVALID_DESTINATION",
          "Thư mục cha của đích sao lưu không hợp lệ.",
          400,
        );
      }
      const destResolved = path.join(
        destParentReal,
        path.basename(destLexical),
      );
      let trustedResolved: string;
      let dbDirResolved: string;
      let mediaResolved: string;
      try {
        trustedResolved = await fs.realpath(
          path.resolve(options.trustedDataDir),
        );
        dbDirResolved = await fs.realpath(
          path.dirname(path.resolve(options.databasePath)),
        );
        mediaResolved = await fs.realpath(
          path.resolve(options.mediaStorageDir),
        );
      } catch (err) {
        throw new BackupServiceError(
          "INVALID_DESTINATION",
          `Không thể xác minh đường dẫn dữ liệu được bảo vệ: ${err instanceof Error ? err.message : String(err)}`,
          400,
        );
      }

      if (
        isSubPathOrEqual(destResolved, trustedResolved) ||
        isSubPathOrEqual(destResolved, dbDirResolved) ||
        isSubPathOrEqual(destResolved, mediaResolved) ||
        isSubPathOrEqual(trustedResolved, destResolved)
      ) {
        throw new BackupServiceError(
          "INVALID_DESTINATION",
          "Thư mục sao lưu không được nằm trong hoặc chứa thư mục dữ liệu ứng dụng.",
          400,
        );
      }

      try {
        await fs.access(destResolved);
        throw new BackupServiceError(
          "DESTINATION_EXISTS",
          "Thư mục đích đã tồn tại.",
          409,
        );
      } catch (err) {
        if (err instanceof BackupServiceError) throw err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT") {
          throw new BackupServiceError(
            "INVALID_DESTINATION",
            "Không thể kiểm tra thư mục đích sao lưu.",
            400,
            { cause: err },
          );
        }
        // Destination does not exist (ENOENT) — expected
      }

      const generationId = createGenerationId();
      const createdAt = new Date().toISOString();
      stagingDir = `${destResolved}.staging-${generationId}`;
      await fs.mkdir(stagingDir, { recursive: true });

      // 1. WAL checkpoint
      const cpRes = await options.client.execute(
        "PRAGMA wal_checkpoint(TRUNCATE)",
      );
      const cpRow = cpRes.rows[0] as Record<string, unknown> | undefined;
      const busy = Number(cpRow?.busy ?? 0);
      if (busy !== 0) {
        throw new BackupServiceError(
          "CHECKPOINT_BUSY",
          "Cơ sở dữ liệu đang bận, không thể checkpoint WAL.",
          409,
        );
      }

      // 2. VACUUM INTO staging DB
      const stagedDbPath = path.join(stagingDir, "database.sqlite");
      const escapedDbPath = stagedDbPath.replace(/'/g, "''");
      try {
        await options.client.execute(`VACUUM INTO '${escapedDbPath}'`);
      } catch (err) {
        throw new BackupServiceError(
          "DATABASE_SNAPSHOT_FAILED",
          `Không thể tạo bản sao cơ sở dữ liệu: ${err instanceof Error ? err.message : String(err)}`,
          500,
        );
      }

      const dbMeta = await computeFileSha256AndSize(stagedDbPath);
      const manifestFiles: BackupManifestFileEntry[] = [
        {
          relativePath: "database.sqlite",
          sizeBytes: dbMeta.sizeBytes,
          sha256: dbMeta.sha256,
        },
      ];

      // 3. Media snapshot (fail-closed)
      const mediaLstat = await fs
        .lstat(path.resolve(options.mediaStorageDir))
        .catch((err) => {
          throw new BackupServiceError(
            "MEDIA_COPY_FAILED",
            `Không thể truy cập thư mục media: ${err instanceof Error ? err.message : String(err)}`,
            500,
          );
        });
      if (mediaLstat.isSymbolicLink()) {
        throw new BackupServiceError(
          "UNSAFE_BACKUP_PATH",
          "Thư mục media gốc không được là symlink.",
          400,
        );
      }
      if (!mediaLstat.isDirectory()) {
        throw new BackupServiceError(
          "MEDIA_COPY_FAILED",
          "Đường dẫn media không phải là thư mục.",
          500,
        );
      }

      const stagedMediaRoot = path.join(stagingDir, "media");
      await fs.mkdir(stagedMediaRoot, { recursive: true });
      const seenLower = new Set<string>();
      let mediaFileCount = 0;

      const walkMedia = async (currentDir: string, relPrefix: string) => {
        let entries;
        try {
          entries = await fs.readdir(currentDir, { withFileTypes: true });
        } catch (err) {
          throw new BackupServiceError(
            "MEDIA_COPY_FAILED",
            `Không thể đọc thư mục media: ${err instanceof Error ? err.message : String(err)}`,
            500,
          );
        }
        for (const entry of entries) {
          const fullSrc = path.join(currentDir, entry.name);
          const stat = await fs.lstat(fullSrc);
          if (stat.isSymbolicLink()) {
            throw new BackupServiceError(
              "UNSAFE_BACKUP_PATH",
              `Phát hiện symlink không an toàn: ${entry.name}`,
              400,
            );
          }
          const relPosix = relPrefix
            ? `${relPrefix}/${entry.name}`
            : entry.name;
          if (stat.isDirectory()) {
            await fs.mkdir(path.join(stagedMediaRoot, relPosix), {
              recursive: true,
            });
            await walkMedia(fullSrc, relPosix);
          } else if (stat.isFile()) {
            const normRel = normalizeManifestRelativePath(`media/${relPosix}`);
            const lower = normRel.toLowerCase();
            if (seenLower.has(lower)) {
              throw new BackupServiceError(
                "UNSAFE_BACKUP_PATH",
                `Xung đột tên tệp không phân biệt hoa thường: ${normRel}`,
                400,
              );
            }
            seenLower.add(lower);
            const destFile = path.join(stagingDir!, normRel);
            await fs.mkdir(path.dirname(destFile), { recursive: true });
            await fs.copyFile(fullSrc, destFile);
            const copiedMeta = await computeFileSha256AndSize(destFile);
            manifestFiles.push({
              relativePath: normRel,
              sizeBytes: copiedMeta.sizeBytes,
              sha256: copiedMeta.sha256,
            });
            mediaFileCount++;
          }
        }
      };

      await walkMedia(mediaResolved, "");
      manifestFiles.sort((a, b) =>
        a.relativePath.localeCompare(b.relativePath),
      );

      const manifest = parseBackupManifest({
        backupFormatVersion: BACKUP_FORMAT_VERSION,
        appVersion: options.appVersion ?? "0.1.0",
        schemaVersion: options.schemaVersion,
        generationId,
        createdAt,
        files: manifestFiles,
      });

      const stagedManifestPath = path.join(stagingDir, "manifest.json");
      await fs.writeFile(
        stagedManifestPath,
        JSON.stringify(manifest, null, 2),
        "utf8",
      );

      // 4. Finalize
      try {
        await fs.rename(stagingDir, destResolved);
        stagingDir = null;
      } catch (err) {
        throw new BackupServiceError(
          "BACKUP_FINALIZATION_FAILED",
          `Không thể hoàn tất thư mục sao lưu: ${err instanceof Error ? err.message : String(err)}`,
          500,
        );
      }

      const totalBackupSizeBytes = manifest.files.reduce(
        (sum, f) => sum + f.sizeBytes,
        0,
      );
      return {
        destinationDir: destResolved,
        generationId,
        databaseChecksum: dbMeta.sha256,
        mediaFileCount,
        totalBackupSizeBytes,
        manifestPath: path.join(destResolved, "manifest.json"),
        createdAt,
      };
    } catch (err) {
      let cleanupError: string | undefined;
      if (stagingDir) {
        try {
          await fs.rm(stagingDir, { recursive: true, force: true });
        } catch (cleanupErr) {
          cleanupError =
            cleanupErr instanceof Error
              ? cleanupErr.message
              : String(cleanupErr);
        }
      }
      if (err instanceof BackupServiceError) {
        if (cleanupError) err.cleanupError = cleanupError;
        throw err;
      }
      if (err instanceof BackupManifestError) {
        throw new BackupServiceError("INVALID_MANIFEST", err.message, 400, {
          cause: err,
          cleanupError,
        });
      }
      throw new BackupServiceError(
        "BACKUP_FINALIZATION_FAILED",
        "Lỗi hệ thống tệp trong quá trình sao lưu.",
        500,
        { cause: err, cleanupError },
      );
    } finally {
      if (lockHandle !== null) {
        appMaintenanceLock.release(lockHandle.token);
      }
    }
  }
}

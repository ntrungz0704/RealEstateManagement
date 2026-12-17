import crypto from "node:crypto";
import path from "node:path";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import {
  mediaDeletionTasks,
  properties,
  propertyHistory,
  propertyMedia,
  type PropertyMediaRow,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import {
  commitStagedMediaDeletion,
  computeDeterministicStagedPath,
  deleteContainedMediaFile,
  inspectMediaFilePresence,
  MediaSecurityError,
  readContainedMediaFile,
  restoreStagedMediaFile,
  stageMediaFileForDeletion,
  validateFileContentAndExtension,
  writeMediaFileSafely,
} from "./mediaStorage.js";
import { PropertyError } from "./property.service.js";

export interface PublicPropertyMediaDto {
  id: string;
  propertyId: string;
  mediaType: string;
  category: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  isPrimary: boolean;
  sortOrder: number;
  uploadedAt: string;
  url: string;
}

function toPublicMediaDto(row: PropertyMediaRow): PublicPropertyMediaDto {
  return {
    id: row.id,
    propertyId: row.propertyId,
    mediaType: row.mediaType,
    category: row.category,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    checksumSha256: row.checksumSha256,
    isPrimary: row.isPrimary,
    sortOrder: row.sortOrder,
    uploadedAt: row.uploadedAt,
    url: `/api/v1/properties/${row.propertyId}/media/${row.id}`,
  };
}

export interface MediaServiceConfig {
  dataDir: string;
  maxImageMb: number;
  maxPdfMb: number;
}

export interface MediaFsOps {
  stageForDeletion: (
    storageRoot: string,
    relativePath: string,
    trustedDataDir?: string,
    explicitStagedPath?: string,
  ) => string | null;
  commitDeletion: (
    stagedPath: string,
    storageRoot?: string,
    trustedDataDir?: string,
  ) => boolean;
  restoreStaged: (
    stagedPath: string,
    storageRoot: string,
    relativePath: string,
    trustedDataDir?: string,
  ) => void;
}

const DEFAULT_FS_OPS: MediaFsOps = {
  stageForDeletion: stageMediaFileForDeletion,
  commitDeletion: commitStagedMediaDeletion,
  restoreStaged: restoreStagedMediaFile,
};

export class MediaService {
  private readonly trustedDataDir: string;
  private readonly storageRoot: string;
  private readonly fsOps: MediaFsOps;

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly config: MediaServiceConfig,
    fsOps: MediaFsOps = DEFAULT_FS_OPS,
  ) {
    this.trustedDataDir = path.resolve(config.dataDir);
    this.storageRoot = path.resolve(this.trustedDataDir, "media");
    this.fsOps = fsOps;
  }

  getStorageRoot(): string {
    return this.storageRoot;
  }

  private async assertPropertyExists(propertyId: string): Promise<void> {
    const rows = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(and(eq(properties.id, propertyId), isNull(properties.deletedAt)))
      .limit(1);
    if (rows.length === 0) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }
  }

  async listMedia(propertyId: string): Promise<PublicPropertyMediaDto[]> {
    await this.assertPropertyExists(propertyId);
    const rows = await this.db
      .select()
      .from(propertyMedia)
      .where(eq(propertyMedia.propertyId, propertyId))
      .orderBy(asc(propertyMedia.sortOrder), asc(propertyMedia.uploadedAt));
    return rows.map(toPublicMediaDto);
  }

  async uploadMedia(
    propertyId: string,
    fileBuffer: Buffer,
    originalFilename: string,
    category = "GENERAL",
    isPrimary = false,
  ): Promise<PublicPropertyMediaDto> {
    await this.assertPropertyExists(propertyId);

    if (fileBuffer.length === 0) {
      throw new MediaSecurityError(
        "EMPTY_FILE",
        400,
        "Tệp tải lên không được rỗng.",
      );
    }

    const detected = validateFileContentAndExtension(
      fileBuffer,
      originalFilename,
    );

    const maxBytes =
      detected.mediaType === "IMAGE"
        ? this.config.maxImageMb * 1024 * 1024
        : this.config.maxPdfMb * 1024 * 1024;

    if (fileBuffer.length > maxBytes) {
      const limitMb =
        detected.mediaType === "IMAGE"
          ? this.config.maxImageMb
          : this.config.maxPdfMb;
      throw new MediaSecurityError(
        "FILE_TOO_LARGE",
        413,
        `Dung lượng tệp vượt quá giới hạn cho phép (${limitMb} MB).`,
      );
    }

    const mediaId = crypto.randomUUID();
    const internalFilename = `${mediaId}${detected.extension}`;
    const relativePath = `${propertyId}/${internalFilename}`;

    const { checksumSha256, safeRelativePath } = writeMediaFileSafely(
      this.storageRoot,
      relativePath,
      fileBuffer,
      this.trustedDataDir,
    );

    const nowIso = new Date().toISOString();
    const newRow: PropertyMediaRow = {
      id: mediaId,
      propertyId,
      mediaType: detected.mediaType,
      category: category.trim() || "GENERAL",
      fileName:
        path.basename(originalFilename).slice(0, 255) || internalFilename,
      relativeFilePath: safeRelativePath,
      mimeType: detected.mimeType,
      fileSizeBytes: fileBuffer.length,
      checksumSha256,
      isPrimary: detected.mediaType === "IMAGE" ? isPrimary : false,
      sortOrder: 0,
      uploadedAt: nowIso,
    };

    try {
      await withDbTransaction(this.db, async () => {
        await this.db.insert(propertyMedia).values(newRow);
        await this.db.insert(propertyHistory).values({
          id: crypto.randomUUID(),
          propertyId,
          fieldName: "MediaAdded",
          oldValue: null,
          newValue: JSON.stringify({
            mediaId: newRow.id,
            mediaType: newRow.mediaType,
            fileName: newRow.fileName,
            category: newRow.category,
          }),
          changeReason: null,
          changedAt: nowIso,
        });
      });
    } catch (err) {
      try {
        deleteContainedMediaFile(
          this.storageRoot,
          safeRelativePath,
          this.trustedDataDir,
        );
      } catch {
        // Ignore cleanup error
      }
      throw err;
    }

    return toPublicMediaDto(newRow);
  }

  async getMediaFile(
    propertyId: string,
    mediaId: string,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    await this.assertPropertyExists(propertyId);

    const rows = await this.db
      .select()
      .from(propertyMedia)
      .where(
        and(
          eq(propertyMedia.id, mediaId),
          eq(propertyMedia.propertyId, propertyId),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new MediaSecurityError(
        "MEDIA_NOT_FOUND",
        404,
        "Không tìm thấy tệp phương tiện.",
      );
    }

    const buffer = readContainedMediaFile(
      this.storageRoot,
      row.relativeFilePath,
      this.trustedDataDir,
    );
    return {
      buffer,
      mimeType: row.mimeType,
      fileName: row.fileName,
    };
  }

  async deleteMedia(propertyId: string, mediaId: string): Promise<void> {
    await this.assertPropertyExists(propertyId);

    const rows = await this.db
      .select()
      .from(propertyMedia)
      .where(
        and(
          eq(propertyMedia.id, mediaId),
          eq(propertyMedia.propertyId, propertyId),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new MediaSecurityError(
        "MEDIA_NOT_FOUND",
        404,
        "Không tìm thấy tệp phương tiện.",
      );
    }

    const taskId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const expectedStagedPath = computeDeterministicStagedPath(
      this.storageRoot,
      taskId,
      this.trustedDataDir,
    );

    // State 1: Persist deletion INTENT with deterministic stagedPath BEFORE any filesystem mutation
    await this.db.insert(mediaDeletionTasks).values({
      id: taskId,
      mediaId,
      propertyId,
      relativeFilePath: row.relativeFilePath,
      stagedPath: expectedStagedPath,
      status: "INTENT",
      lastError: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // State 2: Stage physical file to the pre-recorded deterministic stagedPath
    let stagedPath: string | null = null;
    try {
      stagedPath = this.fsOps.stageForDeletion(
        this.storageRoot,
        row.relativeFilePath,
        this.trustedDataDir,
        expectedStagedPath,
      );
      await this.db
        .update(mediaDeletionTasks)
        .set({
          stagedPath: stagedPath ?? "",
          status: "STAGED",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(mediaDeletionTasks.id, taskId));
    } catch (stageErr) {
      await this.db
        .update(mediaDeletionTasks)
        .set({
          lastError:
            stageErr instanceof Error ? stageErr.message : String(stageErr),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(mediaDeletionTasks.id, taskId));
      throw stageErr;
    }

    // State 3: Atomically delete property_media row, write MediaRemoved history, and transition task to PENDING_CLEANUP
    try {
      await withDbTransaction(this.db, async () => {
        await this.db
          .delete(propertyMedia)
          .where(
            and(
              eq(propertyMedia.id, mediaId),
              eq(propertyMedia.propertyId, propertyId),
            ),
          );

        await this.db.insert(propertyHistory).values({
          id: crypto.randomUUID(),
          propertyId,
          fieldName: "MediaRemoved",
          oldValue: JSON.stringify({
            mediaId: row.id,
            mediaType: row.mediaType,
            fileName: row.fileName,
            category: row.category,
          }),
          newValue: null,
          changeReason: null,
          changedAt: new Date().toISOString(),
        });

        await this.db
          .update(mediaDeletionTasks)
          .set({
            status: "PENDING_CLEANUP",
            updatedAt: new Date().toISOString(),
          })
          .where(eq(mediaDeletionTasks.id, taskId));
      });
    } catch (dbErr) {
      if (stagedPath) {
        try {
          this.fsOps.restoreStaged(
            stagedPath,
            this.storageRoot,
            row.relativeFilePath,
            this.trustedDataDir,
          );
          await this.db
            .delete(mediaDeletionTasks)
            .where(eq(mediaDeletionTasks.id, taskId));
        } catch (restoreErr) {
          throw new MediaSecurityError(
            "MEDIA_DELETE_COMPENSATION_FAILED",
            500,
            `Xóa metadata thất bại và không thể khôi phục tệp (${stagedPath} -> ${row.relativeFilePath}): ${restoreErr instanceof Error ? restoreErr.message : String(restoreErr)}`,
          );
        }
      } else {
        await this.db
          .delete(mediaDeletionTasks)
          .where(eq(mediaDeletionTasks.id, taskId));
      }
      throw dbErr;
    }

    // State 4: Physically unlink staged file and remove recovery task
    if (stagedPath) {
      try {
        this.fsOps.commitDeletion(
          stagedPath,
          this.storageRoot,
          this.trustedDataDir,
        );
        await this.db
          .delete(mediaDeletionTasks)
          .where(eq(mediaDeletionTasks.id, taskId));
      } catch (cleanupErr) {
        const errMsg =
          cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr);
        await this.db
          .update(mediaDeletionTasks)
          .set({
            lastError: errMsg,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(mediaDeletionTasks.id, taskId));

        throw new MediaSecurityError(
          "MEDIA_CLEANUP_PENDING",
          500,
          `Metadata đã được xóa và tệp đã được cách ly, nhưng dọn dẹp tệp vật lý thất bại (đã lưu tác vụ khôi phục ${taskId}): ${errMsg}`,
        );
      }
    } else {
      await this.db
        .delete(mediaDeletionTasks)
        .where(eq(mediaDeletionTasks.id, taskId));
    }
  }

  /**
   * Idempotently recovers any incomplete media deletion tasks (`INTENT`,
   * `STAGED`, `PENDING_CLEANUP`) after a failure or process restart.
   */
  async recoverPendingDeletions(): Promise<{
    recovered: number;
    failed: number;
  }> {
    const tasks = await this.db.select().from(mediaDeletionTasks);

    let recovered = 0;
    let failed = 0;

    for (const task of tasks) {
      try {
        if (task.status === "INTENT" || task.status === "STAGED") {
          const { originalExists, stagedExists } = inspectMediaFilePresence(
            this.storageRoot,
            task.relativeFilePath,
            task.stagedPath,
            this.trustedDataDir,
          );

          if (originalExists && !stagedExists) {
            // Crash before rename: original intact, safely cancel task
            await this.db
              .delete(mediaDeletionTasks)
              .where(eq(mediaDeletionTasks.id, task.id));
            recovered++;
          } else if (!originalExists && stagedExists) {
            // Crash after rename (either before or after STAGED update): restore original
            this.fsOps.restoreStaged(
              task.stagedPath,
              this.storageRoot,
              task.relativeFilePath,
              this.trustedDataDir,
            );
            await this.db
              .delete(mediaDeletionTasks)
              .where(eq(mediaDeletionTasks.id, task.id));
            recovered++;
          } else if (originalExists && stagedExists) {
            throw new MediaSecurityError(
              "RECOVERY_CONFLICT_BOTH_EXIST",
              409,
              "Cả tệp gốc và tệp cách ly đều tồn tại; cần kiểm tra thủ công.",
            );
          } else {
            const metaRows = await this.db
              .select({ id: propertyMedia.id })
              .from(propertyMedia)
              .where(eq(propertyMedia.id, task.mediaId))
              .limit(1);
            if (metaRows.length > 0) {
              throw new MediaSecurityError(
                "RECOVERY_MISSING_FILES",
                500,
                "Không tìm thấy cả tệp gốc lẫn tệp cách ly trong khi metadata vẫn tồn tại.",
              );
            }
            await this.db
              .delete(mediaDeletionTasks)
              .where(eq(mediaDeletionTasks.id, task.id));
            recovered++;
          }
        } else if (task.status === "PENDING_CLEANUP") {
          // Metadata already deleted: validate stagedPath and unlink (idempotent if already absent)
          if (task.stagedPath) {
            this.fsOps.commitDeletion(
              task.stagedPath,
              this.storageRoot,
              this.trustedDataDir,
            );
          }
          await this.db
            .delete(mediaDeletionTasks)
            .where(eq(mediaDeletionTasks.id, task.id));
          recovered++;
        }
      } catch (err) {
        failed++;
        await this.db
          .update(mediaDeletionTasks)
          .set({
            lastError: err instanceof Error ? err.message : String(err),
            updatedAt: new Date().toISOString(),
          })
          .where(eq(mediaDeletionTasks.id, task.id));
      }
    }

    return { recovered, failed };
  }
}

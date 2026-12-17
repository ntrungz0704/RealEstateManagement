import crypto from "node:crypto";
import path from "node:path";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyMedia,
  type PropertyMediaRow,
} from "../../core/db/schema.js";
import {
  commitStagedMediaDeletion,
  deleteContainedMediaFile,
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

export class MediaService {
  private readonly storageRoot: string;

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly config: MediaServiceConfig,
  ) {
    this.storageRoot = path.resolve(config.dataDir, "media");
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
      await this.db.insert(propertyMedia).values(newRow);
    } catch (err) {
      // Compensation: remove written file if SQLite persistence fails
      try {
        deleteContainedMediaFile(this.storageRoot, safeRelativePath);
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

    const stagedPath = stageMediaFileForDeletion(
      this.storageRoot,
      row.relativeFilePath,
    );

    try {
      await this.db
        .delete(propertyMedia)
        .where(
          and(
            eq(propertyMedia.id, mediaId),
            eq(propertyMedia.propertyId, propertyId),
          ),
        );
    } catch (dbErr) {
      if (stagedPath) {
        try {
          restoreStagedMediaFile(
            stagedPath,
            this.storageRoot,
            row.relativeFilePath,
          );
        } catch (restoreErr) {
          throw new MediaSecurityError(
            "MEDIA_DELETE_COMPENSATION_FAILED",
            500,
            `Xóa metadata thất bại và không thể khôi phục tệp đã tạm chuyển (${stagedPath} -> ${row.relativeFilePath}): ${restoreErr instanceof Error ? restoreErr.message : String(restoreErr)}`,
          );
        }
      }
      throw dbErr;
    }

    if (stagedPath) {
      commitStagedMediaDeletion(stagedPath);
    }
  }
}

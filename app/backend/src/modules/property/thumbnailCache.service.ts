import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { and, eq, ne } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import { propertyImages, type PropertyImageRow } from "../../core/db/schema.js";
import {
  evaluateImagePermission,
  ImageFetchError,
  ImageFetchService,
  PermissionConditionsSchema,
} from "./imageFetch.service.js";

export type ThumbnailVariant = "list" | "detail";

export interface ThumbnailCacheOptions {
  /** Cache root — MUST remain outside DATA_DIR/media/ and excluded from backups */
  cacheDir?: string;
  /** Default 500 MB configurable quota */
  maxQuotaBytes?: number;
  /** Default TTL in ms (24h) — capped by permission_conditions_json.maxCacheTtlHours */
  defaultTtlMs?: number;
  /** Max concurrent sharp thumbnail generations (default 3) */
  maxConcurrency?: number;
  /** Decompression bomb guard (default 25 MP) */
  maxInputPixels?: number;
  /** Max single dimension (default 10,000 px) */
  maxDimensionPx?: number;
  clock?: () => Date;
}

export interface ThumbnailResult {
  buffer: Buffer;
  mimeType: "image/webp";
  cacheHit: boolean;
  cacheKey: string;
  byteLength: number;
  width: number;
  height: number;
}

interface CacheEntryMeta {
  cacheKey: string;
  filePath: string;
  sizeBytes: number;
  lastAccessMs: number;
  expiresAtMs: number;
}

const DEFAULT_MAX_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEFAULT_MAX_CONCURRENCY = 3;
const DEFAULT_MAX_INPUT_PIXELS = 25_000_000; // 25 MP
const DEFAULT_MAX_DIMENSION_PX = 10_000;

const VARIANT_CONFIG: Record<ThumbnailVariant, { width: number; quality: number }> = {
  list: { width: 400, quality: 75 },
  detail: { width: 800, quality: 80 },
};

export class ThumbnailCacheService {
  private readonly cacheDir: string;
  private readonly maxQuotaBytes: number;
  private readonly defaultTtlMs: number;
  private readonly maxConcurrency: number;
  private readonly maxInputPixels: number;
  private readonly maxDimensionPx: number;
  private readonly clock: () => Date;

  private readonly entries = new Map<string, CacheEntryMeta>();
  private readonly activePins = new Map<string, number>();
  private readonly inFlight = new Map<string, Promise<ThumbnailResult>>();
  private totalBytes = 0;
  private activeGen = 0;
  private readonly genQueue: Array<() => void> = [];

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly imageFetchService: ImageFetchService,
    options: ThumbnailCacheOptions = {},
  ) {
    this.cacheDir = path.resolve(
      options.cacheDir ?? path.join(os.tmpdir(), "rem-cache", "thumbnails"),
    );
    this.maxQuotaBytes = options.maxQuotaBytes ?? DEFAULT_MAX_QUOTA_BYTES;
    this.defaultTtlMs = options.defaultTtlMs ?? DEFAULT_TTL_MS;
    this.maxConcurrency = options.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY;
    this.maxInputPixels = options.maxInputPixels ?? DEFAULT_MAX_INPUT_PIXELS;
    this.maxDimensionPx = options.maxDimensionPx ?? DEFAULT_MAX_DIMENSION_PX;
    this.clock = options.clock ?? (() => new Date());
  }

  getStats(): { entryCount: number; totalBytes: number; maxQuotaBytes: number; cacheDir: string } {
    return {
      entryCount: this.entries.size,
      totalBytes: this.totalBytes,
      maxQuotaBytes: this.maxQuotaBytes,
      cacheDir: this.cacheDir,
    };
  }

  pinEntry(cacheKey: string): void {
    this.activePins.set(cacheKey, (this.activePins.get(cacheKey) ?? 0) + 1);
  }

  unpinEntry(cacheKey: string): void {
    const cur = this.activePins.get(cacheKey) ?? 0;
    if (cur <= 1) this.activePins.delete(cacheKey);
    else this.activePins.set(cacheKey, cur - 1);
  }

  /**
   * Computes a collision-free cache key incorporating propertyId, imageId, variant,
   * source URL, and permission state so source/permission changes auto-invalidate.
   */
  computeCacheKey(row: PropertyImageRow, variant: ThumbnailVariant): string {
    const raw = [
      row.propertyId,
      row.id,
      variant,
      row.originalUrl ?? "",
      row.cachePermission,
      row.displayPermission,
      row.permissionConditionsJson ?? "",
      row.permissionExpiresAt ?? "",
    ].join("|");
    return createHash("sha256").update(raw).digest("hex");
  }

  private resolveSafeCachePath(fileName: string): string {
    const resolved = path.resolve(this.cacheDir, path.basename(fileName));
    if (!resolved.startsWith(this.cacheDir + path.sep) && resolved !== this.cacheDir) {
      throw new ImageFetchError("SSRF_BLOCKED", "Đường dẫn cache không hợp lệ.", 400);
    }
    return resolved;
  }

  private computeEffectiveTtlMs(row: PropertyImageRow, nowMs: number): number {
    let ttlMs = this.defaultTtlMs;
    if (row.permissionConditionsJson) {
      try {
        const parsed = PermissionConditionsSchema.safeParse(
          JSON.parse(row.permissionConditionsJson),
        );
        if (parsed.success && parsed.data.maxCacheTtlHours) {
          ttlMs = Math.min(ttlMs, parsed.data.maxCacheTtlHours * 3_600_000);
        }
      } catch {
        // Fail closed handled by evaluateImagePermission
      }
    }
    if (row.permissionExpiresAt) {
      const expMs = Date.parse(row.permissionExpiresAt);
      if (Number.isFinite(expMs)) {
        ttlMs = Math.min(ttlMs, Math.max(0, expMs - nowMs));
      }
    }
    return ttlMs;
  }

  private async acquireGenSlot(): Promise<void> {
    if (this.activeGen < this.maxConcurrency) {
      this.activeGen++;
      return;
    }
    await new Promise<void>((resolve) => this.genQueue.push(resolve));
    this.activeGen++;
  }

  private releaseGenSlot(): void {
    this.activeGen = Math.max(0, this.activeGen - 1);
    const next = this.genQueue.shift();
    if (next) next();
  }

  private async evictIfNeeded(incomingBytes: number): Promise<void> {
    if (this.totalBytes + incomingBytes <= this.maxQuotaBytes) return;

    // Sort least-recently-used first
    const candidates = Array.from(this.entries.values()).sort(
      (a, b) => a.lastAccessMs - b.lastAccessMs,
    );

    for (const entry of candidates) {
      if (this.totalBytes + incomingBytes <= this.maxQuotaBytes) break;
      // Never evict an actively pinned file in use by a request
      if ((this.activePins.get(entry.cacheKey) ?? 0) > 0) continue;

      this.entries.delete(entry.cacheKey);
      this.totalBytes = Math.max(0, this.totalBytes - entry.sizeBytes);
      await fs.rm(entry.filePath, { force: true }).catch(() => {});
    }
  }

  /**
   * Removes orphaned .tmp files and unregistered files strictly inside cacheDir.
   * Never touches files outside cacheDir or persistent DATA_DIR/media/.
   */
  async cleanupOrphans(): Promise<number> {
    let removed = 0;
    try {
      await fs.mkdir(this.cacheDir, { recursive: true });
      const files = await fs.readdir(this.cacheDir);
      const knownPaths = new Set(Array.from(this.entries.values()).map((e) => e.filePath));
      for (const f of files) {
        const full = this.resolveSafeCachePath(f);
        if (f.endsWith(".tmp") || !knownPaths.has(full)) {
          await fs.rm(full, { force: true }).catch(() => {});
          removed++;
        }
      }
    } catch {
      // Ignore missing dir
    }
    return removed;
  }

  /**
   * Returns an optimized WebP thumbnail from bounded LRU cache, or fetches & generates it
   * via ImageFetchService + sharp only when both DISPLAY and CACHE permissions pass.
   */
  async getOrCreateThumbnail(params: {
    propertyId: string;
    imageId: string;
    variant: ThumbnailVariant;
  }): Promise<ThumbnailResult> {
    const now = this.clock();
    const nowMs = now.getTime();

    const [row] = await this.db
      .select()
      .from(propertyImages)
      .where(
        and(
          eq(propertyImages.id, params.imageId),
          eq(propertyImages.propertyId, params.propertyId),
          ne(propertyImages.status, "REMOVED"),
        ),
      )
      .limit(1);

    if (!row || !row.originalUrl) {
      throw new ImageFetchError(
        "IMAGE_NOT_FOUND",
        "Không tìm thấy tham chiếu hình ảnh hợp lệ.",
        404,
      );
    }

    // Enforce DISPLAY and CACHE permissions independently before serving or generating
    const displayPerm = evaluateImagePermission(row, "DISPLAY", now);
    if (!displayPerm.allowed) {
      throw new ImageFetchError(displayPerm.code, displayPerm.reason, 403);
    }
    const cachePerm = evaluateImagePermission(row, "CACHE", now);
    if (!cachePerm.allowed) {
      throw new ImageFetchError(cachePerm.code, cachePerm.reason, 403);
    }

    const cacheKey = this.computeCacheKey(row, params.variant);

    // Check cache hit (and verify TTL not expired)
    const existing = this.entries.get(cacheKey);
    if (existing) {
      if (existing.expiresAtMs > nowMs) {
        this.pinEntry(cacheKey);
        try {
          const buf = await fs.readFile(existing.filePath);
          existing.lastAccessMs = nowMs;
          const meta = await sharp(buf).metadata();
          return {
            buffer: buf,
            mimeType: "image/webp",
            cacheHit: true,
            cacheKey,
            byteLength: buf.length,
            width: meta.width ?? 0,
            height: meta.height ?? 0,
          };
        } catch {
          // Cache file disappeared on disk; remove stale entry and regenerate
          this.entries.delete(cacheKey);
          this.totalBytes = Math.max(0, this.totalBytes - existing.sizeBytes);
        } finally {
          this.unpinEntry(cacheKey);
        }
      } else {
        // Expired cache entry — invalidate
        this.entries.delete(cacheKey);
        this.totalBytes = Math.max(0, this.totalBytes - existing.sizeBytes);
        await fs.rm(existing.filePath, { force: true }).catch(() => {});
      }
    }

    // In-flight deduplication for concurrent thumbnail generation
    const inflight = this.inFlight.get(cacheKey);
    if (inflight) return inflight;

    const task = this.generateAndCache(row, params.variant, cacheKey).finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, task);
    return task;
  }

  private async generateAndCache(
    row: PropertyImageRow,
    variant: ThumbnailVariant,
    cacheKey: string,
  ): Promise<ThumbnailResult> {
    // 1. Secure fetch via WP-IMAGE-01C ImageFetchService (enforces SSRF, DNS pinning, magic bytes)
    const fetched = await this.imageFetchService.fetchAuthorizedImage({
      propertyId: row.propertyId,
      imageId: row.id,
      operation: "CACHE",
    });

    if (!fetched.buffer || fetched.buffer.length === 0) {
      throw new ImageFetchError("UNSUPPORTED_FORMAT", "Dữ liệu hình ảnh trống.", 400);
    }

    await this.acquireGenSlot();
    let tmpPath: string | null = null;
    try {
      // 2. Decode with decompression bomb & dimension guards
      const instance = sharp(fetched.buffer, {
        limitInputPixels: this.maxInputPixels,
        failOn: "error",
      });
      let meta: Metadata;
      try {
        meta = await instance.metadata();
      } catch {
        throw new ImageFetchError(
          "UNSUPPORTED_FORMAT",
          "Tệp hình ảnh bị lỗi hoặc vượt quá giới hạn pixel cho phép.",
          400,
        );
      }

      if (
        !meta.width ||
        !meta.height ||
        meta.width > this.maxDimensionPx ||
        meta.height > this.maxDimensionPx ||
        meta.width * meta.height > this.maxInputPixels
      ) {
        throw new ImageFetchError(
          "UNSUPPORTED_FORMAT",
          "Kích thước hình ảnh vượt quá giới hạn an toàn.",
          400,
        );
      }

      const cfg = VARIANT_CONFIG[variant];
      const outBuffer = await sharp(fetched.buffer, {
        limitInputPixels: this.maxInputPixels,
      })
        .rotate()
        .resize({ width: cfg.width, withoutEnlargement: true })
        .webp({ quality: cfg.quality })
        .toBuffer();

      const outMeta = await sharp(outBuffer).metadata();

      // 3. Enforce bounded LRU quota & write atomically via randomized temp file
      await fs.mkdir(this.cacheDir, { recursive: true });
      await this.evictIfNeeded(outBuffer.length);

      const finalPath = this.resolveSafeCachePath(`${cacheKey}.webp`);
      tmpPath = this.resolveSafeCachePath(`${cacheKey}-${randomUUID()}.tmp`);
      await fs.writeFile(tmpPath, outBuffer);
      await fs.rename(tmpPath, finalPath);
      tmpPath = null;

      const nowMs = this.clock().getTime();
      const ttlMs = this.computeEffectiveTtlMs(row, nowMs);
      const entry: CacheEntryMeta = {
        cacheKey,
        filePath: finalPath,
        sizeBytes: outBuffer.length,
        lastAccessMs: nowMs,
        expiresAtMs: nowMs + ttlMs,
      };
      this.entries.set(cacheKey, entry);
      this.totalBytes += outBuffer.length;

      return {
        buffer: outBuffer,
        mimeType: "image/webp",
        cacheHit: false,
        cacheKey,
        byteLength: outBuffer.length,
        width: outMeta.width ?? 0,
        height: outMeta.height ?? 0,
      };
    } catch (err) {
      if (err instanceof ImageFetchError) throw err;
      throw new ImageFetchError(
        "UNSUPPORTED_FORMAT",
        "Không thể xử lý hoặc tạo thumbnail cho hình ảnh này.",
        400,
      );
    } finally {
      if (tmpPath) {
        await fs.rm(tmpPath, { force: true }).catch(() => {});
      }
      this.releaseGenSlot();
    }
  }
}

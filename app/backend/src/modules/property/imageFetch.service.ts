import { createHash, randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { and, eq, ne } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { z } from "zod";
import * as schema from "../../core/db/schema.js";
import { propertyImages, type PropertyImageRow } from "../../core/db/schema.js";
import {
  isBlockedIp,
  type DnsLookupFn,
} from "../collection/url-security.js";

export type ImageFetchOperation =
  | "DISPLAY"
  | "CACHE"
  | "RETAIN"
  | "COMMERCIAL_REUSE";

export type ImageFetchErrorCode =
  | "IMAGE_NOT_FOUND"
  | "PERMISSION_REQUIRED"
  | "PERMISSION_EXPIRED"
  | "PERMISSION_CONDITION_FAILED"
  | "SSRF_BLOCKED"
  | "REDIRECT_BLOCKED"
  | "UNSUPPORTED_FORMAT"
  | "FILE_TOO_LARGE"
  | "FETCH_TIMEOUT"
  | "SOURCE_UNAVAILABLE";

export class ImageFetchError extends Error {
  constructor(
    public readonly code: ImageFetchErrorCode,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "ImageFetchError";
  }
}

export const PermissionConditionsSchema = z
  .object({
    allowedOperations: z
      .array(z.enum(["DISPLAY", "CACHE", "RETAIN", "COMMERCIAL_REUSE"]))
      .min(1),
    allowedDomains: z.array(z.string().min(1).max(255)).optional(),
    maxCacheTtlHours: z.number().positive().max(720).optional(),
    requireAttribution: z.boolean().optional(),
  })
  .strict();

export type PermissionConditions = z.infer<typeof PermissionConditionsSchema>;

export interface ImageFetchServiceOptions {
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  maxConcurrency?: number;
  tempDir?: string;
  dnsLookup?: DnsLookupFn;
  /** ONLY for isolated local unit/integration tests; never enabled in production */
  allowUnsafeLocalHttpForTesting?: boolean;
  clock?: () => Date;
}

export interface VerifiedImageFetchResult {
  imageId: string;
  propertyId: string;
  finalUrl: string;
  detectedMimeType: "image/jpeg" | "image/png" | "image/webp";
  byteLength: number;
  sha256: string;
  redirectCount: number;
  tempCleanedUp: boolean;
  /** Verified image bytes (in-memory only, never written to persistent media unless RETAIN is granted) */
  buffer?: Buffer;
}

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_TIMEOUT_MS = 8_000; // 8 seconds
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_CONCURRENCY = 3;

const NUMERIC_IP_REGEX = /^(\d+|0x[0-9a-f]+|0[0-7]+)$/i;
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost"];

/**
 * Verifies actual image file signature (magic bytes) — never trusts Content-Type alone.
 * Supports only JPEG, PNG, and WebP.
 */
export function detectImageSignature(
  buf: Buffer,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function normalizeMimeHeader(raw: string | undefined): string {
  if (!raw) return "";
  return raw.split(";")[0]!.trim().toLowerCase();
}

/**
 * Evaluates independent permission dimensions, expiry, and machine-enforceable conditions.
 * Always fails closed on missing, unknown, expired, or malformed values.
 */
export function evaluateImagePermission(
  row: PropertyImageRow,
  operation: ImageFetchOperation,
  now: Date,
): { allowed: true } | { allowed: false; code: ImageFetchErrorCode; reason: string } {
  // 1. Expiry check (checked at operation time)
  if (row.permissionExpiresAt) {
    const exp = Date.parse(row.permissionExpiresAt);
    if (!Number.isFinite(exp) || exp <= now.getTime()) {
      return {
        allowed: false,
        code: "PERMISSION_EXPIRED",
        reason: "Quyền sử dụng hình ảnh đã hết hạn.",
      };
    }
  }

  // 2. Select independent permission column for requested operation
  const permByOp: Record<ImageFetchOperation, string> = {
    DISPLAY: row.displayPermission,
    CACHE: row.cachePermission,
    RETAIN: row.retentionPermission,
    COMMERCIAL_REUSE: row.commercialReusePermission,
  };
  const state = permByOp[operation];

  if (state === "VERIFIED_ALLOWED") {
    return { allowed: true };
  }

  if (state === "ALLOWED_WITH_CONDITIONS") {
    if (!row.permissionConditionsJson) {
      return {
        allowed: false,
        code: "PERMISSION_CONDITION_FAILED",
        reason: "Thiếu điều kiện quyền (permission_conditions_json).",
      };
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(row.permissionConditionsJson);
    } catch {
      return {
        allowed: false,
        code: "PERMISSION_CONDITION_FAILED",
        reason: "Định dạng điều kiện quyền không hợp lệ.",
      };
    }
    const parsed = PermissionConditionsSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return {
        allowed: false,
        code: "PERMISSION_CONDITION_FAILED",
        reason: "Điều kiện quyền chứa trường không hợp lệ hoặc bị thiếu.",
      };
    }
    const cond = parsed.data;
    if (!cond.allowedOperations.includes(operation)) {
      return {
        allowed: false,
        code: "PERMISSION_CONDITION_FAILED",
        reason: `Thao tác ${operation} không nằm trong danh sách được phép.`,
      };
    }
    if (cond.allowedDomains && cond.allowedDomains.length > 0 && row.originalUrl) {
      try {
        const host = new URL(row.originalUrl).hostname.toLowerCase();
        const domainOk = cond.allowedDomains.some(
          (d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`),
        );
        if (!domainOk) {
          return {
            allowed: false,
            code: "PERMISSION_CONDITION_FAILED",
            reason: "Tên miền nguồn không khớp danh sách tên miền được phép.",
          };
        }
      } catch {
        return {
          allowed: false,
          code: "PERMISSION_CONDITION_FAILED",
          reason: "URL nguồn không hợp lệ để đối chiếu điều kiện tên miền.",
        };
      }
    }
    if (cond.requireAttribution && !row.attributionText?.trim()) {
      return {
        allowed: false,
        code: "PERMISSION_CONDITION_FAILED",
        reason: "Điều kiện quyền yêu cầu thông tin ghi nguồn (attribution).",
      };
    }
    return { allowed: true };
  }

  return {
    allowed: false,
    code: "PERMISSION_REQUIRED",
    reason: `Hình ảnh chưa được cấp quyền cho thao tác ${operation}.`,
  };
}

export class ImageFetchService {
  private readonly maxBytes: number;
  private readonly timeoutMs: number;
  private readonly maxRedirects: number;
  private readonly maxConcurrency: number;
  private readonly tempDir: string;
  private readonly dnsLookup: DnsLookupFn;
  private readonly allowUnsafeLocalHttpForTesting: boolean;
  private readonly clock: () => Date;

  private activeCount = 0;
  private readonly waitQueue: Array<() => void> = [];
  private readonly inFlight = new Map<string, Promise<VerifiedImageFetchResult>>();

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    options: ImageFetchServiceOptions = {},
  ) {
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    this.maxConcurrency = options.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY;
    this.tempDir = options.tempDir ?? path.join(os.tmpdir(), "rem-image-fetch");
    this.dnsLookup =
      options.dnsLookup ??
      (async (hostname: string) => {
        const results = await dns.lookup(hostname, { all: true });
        return results.map((r) => ({ address: r.address, family: r.family }));
      });
    this.allowUnsafeLocalHttpForTesting =
      options.allowUnsafeLocalHttpForTesting ?? false;
    this.clock = options.clock ?? (() => new Date());
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrency) {
      this.activeCount++;
      return;
    }
    await new Promise<void>((resolve) => this.waitQueue.push(resolve));
    this.activeCount++;
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  private async validateAndResolveHop(
    rawUrl: string,
  ): Promise<{ url: URL; pinnedAddress: string; family: number }> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new ImageFetchError("SSRF_BLOCKED", "URL hình ảnh không hợp lệ.", 400);
    }

    if (parsed.username || parsed.password) {
      throw new ImageFetchError(
        "SSRF_BLOCKED",
        "Không cho phép thông tin đăng nhập trong URL.",
        400,
      );
    }

    const isHttps = parsed.protocol === "https:";
    const isHttp = parsed.protocol === "http:";
    if (!isHttps && !(this.allowUnsafeLocalHttpForTesting && isHttp)) {
      throw new ImageFetchError(
        "SSRF_BLOCKED",
        "Chỉ cho phép giao thức HTTPS khi tải hình ảnh.",
        400,
      );
    }

    const host = parsed.hostname.toLowerCase();
    if (
      !this.allowUnsafeLocalHttpForTesting &&
      (host === "localhost" ||
        NUMERIC_IP_REGEX.test(host) ||
        BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s)))
    ) {
      throw new ImageFetchError(
        "SSRF_BLOCKED",
        "Tên miền đích bị chặn bởi chính sách bảo mật.",
        403,
      );
    }

    // If host is already an IP literal
    const cleanHost = host.replace(/^\[|\]$/g, "");
    if (net.isIP(cleanHost)) {
      if (!this.allowUnsafeLocalHttpForTesting && isBlockedIp(cleanHost)) {
        throw new ImageFetchError(
          "SSRF_BLOCKED",
          "Địa chỉ đích thuộc mạng nội bộ hoặc dải IP bị chặn.",
          403,
        );
      }
      return {
        url: parsed,
        pinnedAddress: cleanHost,
        family: net.isIPv6(cleanHost) ? 6 : 4,
      };
    }

    // Resolve DNS and validate ALL returned A/AAAA addresses before connecting
    let records: Array<{ address: string; family: number }>;
    try {
      records = await this.dnsLookup(cleanHost);
    } catch {
      throw new ImageFetchError(
        "SOURCE_UNAVAILABLE",
        "Không thể phân giải tên miền nguồn hình ảnh.",
        502,
      );
    }

    if (!records || records.length === 0) {
      throw new ImageFetchError(
        "SOURCE_UNAVAILABLE",
        "Không tìm thấy bản ghi DNS cho nguồn hình ảnh.",
        502,
      );
    }

    for (const rec of records) {
      if (!this.allowUnsafeLocalHttpForTesting && isBlockedIp(rec.address)) {
        throw new ImageFetchError(
          "SSRF_BLOCKED",
          "Địa chỉ phân giải thuộc mạng nội bộ hoặc dải IP bị chặn.",
          403,
        );
      }
    }

    const first = records[0]!;
    return { url: parsed, pinnedAddress: first.address, family: first.family };
  }

  private async updateFetchAudit(
    imageId: string,
    status: "SUCCESS" | "FAILED" | "BLOCKED",
    sanitizedError: string | null,
  ): Promise<void> {
    const now = this.clock().toISOString();
    await this.db
      .update(propertyImages)
      .set({
        lastFetchStatus: status,
        lastFetchError: sanitizedError,
        lastCheckedAt: now,
        updatedAt: now,
      })
      .where(eq(propertyImages.id, imageId));
  }

  /**
   * Securely fetches an external image referenced by a persisted property_images record.
   * Never accepts arbitrary client URLs; enforces independent permissions, DNS pinning,
   * redirect-hop validation, magic-byte signature verification, size/timeout limits,
   * bounded concurrency, in-flight deduplication, and guaranteed temp-file cleanup.
   */
  async fetchAuthorizedImage(params: {
    propertyId: string;
    imageId: string;
    operation: ImageFetchOperation;
  }): Promise<VerifiedImageFetchResult> {
    const dedupKey = `${params.propertyId}:${params.imageId}:${params.operation}`;
    const existingFlight = this.inFlight.get(dedupKey);
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.executeFetch(params).finally(() => {
      this.inFlight.delete(dedupKey);
    });
    this.inFlight.set(dedupKey, promise);
    return promise;
  }

  private async executeFetch(params: {
    propertyId: string;
    imageId: string;
    operation: ImageFetchOperation;
  }): Promise<VerifiedImageFetchResult> {
    // 1. Load persisted image record bound to the requested propertyId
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
        "Không tìm thấy tham chiếu hình ảnh hợp lệ thuộc bất động sản này.",
        404,
      );
    }

    // 2. Enforce independent permission + expiry + conditions
    const perm = evaluateImagePermission(row, params.operation, this.clock());
    if (!perm.allowed) {
      await this.updateFetchAudit(row.id, "BLOCKED", perm.code);
      throw new ImageFetchError(perm.code, perm.reason, 403);
    }

    await this.acquireSlot();
    let tempFilePath: string | null = null;
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
      tempFilePath = path.join(this.tempDir, `rem-img-${randomUUID()}.tmp`);

      let currentUrl = row.originalUrl;
      let redirectCount = 0;

      while (true) {
        const hop = await this.validateAndResolveHop(currentUrl);
        const hopRes = await this.downloadPinnedHop(
          hop.url,
          hop.pinnedAddress,
          hop.family,
        );

        if (
          hopRes.statusCode >= 300 &&
          hopRes.statusCode < 400 &&
          hopRes.location
        ) {
          redirectCount++;
          if (redirectCount > this.maxRedirects) {
            throw new ImageFetchError(
              "REDIRECT_BLOCKED",
              "Vượt quá số lần chuyển hướng tối đa cho phép.",
              400,
            );
          }
          currentUrl = new URL(hopRes.location, hop.url).toString();
          continue;
        }

        if (hopRes.statusCode < 200 || hopRes.statusCode >= 300) {
          throw new ImageFetchError(
            "SOURCE_UNAVAILABLE",
            "Nguồn hình ảnh không khả dụng.",
            502,
          );
        }

        // 3. Validate actual magic-byte signature + Content-Type consistency
        const detected = detectImageSignature(hopRes.buffer);
        if (!detected) {
          throw new ImageFetchError(
            "UNSUPPORTED_FORMAT",
            "Định dạng tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ.",
            400,
          );
        }

        const headerMime = normalizeMimeHeader(hopRes.contentType);
        const expectedMatches =
          headerMime === detected ||
          (detected === "image/jpeg" && headerMime === "image/jpg");
        if (headerMime && !expectedMatches) {
          throw new ImageFetchError(
            "UNSUPPORTED_FORMAT",
            "Content-Type không khớp với chữ ký tệp hình ảnh thực tế.",
            400,
          );
        }

        // Write to randomized temp file and compute SHA-256
        await fs.writeFile(tempFilePath, hopRes.buffer);
        const sha256 = createHash("sha256").update(hopRes.buffer).digest("hex");

        await this.updateFetchAudit(row.id, "SUCCESS", null);

        return {
          imageId: row.id,
          propertyId: row.propertyId,
          finalUrl: hop.url.toString(),
          detectedMimeType: detected,
          byteLength: hopRes.buffer.length,
          sha256,
          redirectCount,
          tempCleanedUp: true,
          buffer: hopRes.buffer,
        };
      }
    } catch (err) {
      const code: ImageFetchErrorCode =
        err instanceof ImageFetchError ? err.code : "SOURCE_UNAVAILABLE";
      const auditStatus =
        code === "SSRF_BLOCKED" ||
        code === "REDIRECT_BLOCKED" ||
        code === "PERMISSION_REQUIRED" ||
        code === "PERMISSION_EXPIRED" ||
        code === "PERMISSION_CONDITION_FAILED"
          ? "BLOCKED"
          : "FAILED";
      await this.updateFetchAudit(row.id, auditStatus, code);
      if (err instanceof ImageFetchError) throw err;
      throw new ImageFetchError(
        "SOURCE_UNAVAILABLE",
        "Không thể tải hình ảnh từ nguồn.",
        502,
      );
    } finally {
      if (tempFilePath) {
        await fs.rm(tempFilePath, { force: true }).catch(() => {});
      }
      this.releaseSlot();
    }
  }

  private downloadPinnedHop(
    url: URL,
    pinnedAddress: string,
    family: number,
  ): Promise<{
    statusCode: number;
    contentType: string | undefined;
    location: string | undefined;
    buffer: Buffer;
  }> {
    return new Promise((resolve, reject) => {
      const transport = url.protocol === "https:" ? https : http;
      const req = transport.request(
        {
          protocol: url.protocol,
          hostname: url.hostname,
          port: url.port || (url.protocol === "https:" ? 443 : 80),
          path: `${url.pathname}${url.search}`,
          method: "GET",
          agent: false,
          timeout: this.timeoutMs,
          headers: {
            "User-Agent": "RealEstateManagement-ImageFetch/1.0",
            Accept: "image/jpeg,image/png,image/webp",
          },
          // Connection-time IP pinning prevents DNS rebinding TOCTOU (Node 20-26 compatible)
          lookup: (_host, opts, cb) => {
            if (opts && typeof opts === "object" && (opts as { all?: boolean }).all) {
              (
                cb as unknown as (
                  err: null,
                  addrs: Array<{ address: string; family: number }>,
                ) => void
              )(null, [{ address: pinnedAddress, family }]);
            } else {
              cb(null, pinnedAddress, family);
            }
          },
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          const location = res.headers.location;
          const contentType = res.headers["content-type"];

          if (statusCode >= 300 && statusCode < 400 && location) {
            res.resume();
            resolve({ statusCode, contentType, location, buffer: Buffer.alloc(0) });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          let aborted = false;

          res.on("data", (chunk: Buffer) => {
            if (aborted) return;
            totalBytes += chunk.length;
            if (totalBytes > this.maxBytes) {
              aborted = true;
              req.destroy();
              reject(
                new ImageFetchError(
                  "FILE_TOO_LARGE",
                  "Kích thước tệp vượt quá giới hạn 10 MB.",
                  413,
                ),
              );
              return;
            }
            chunks.push(chunk);
          });

          res.on("end", () => {
            if (!aborted) {
              resolve({
                statusCode,
                contentType,
                location,
                buffer: Buffer.concat(chunks),
              });
            }
          });

          res.on("error", () => {
            if (!aborted) {
              reject(
                new ImageFetchError(
                  "SOURCE_UNAVAILABLE",
                  "Kết nối tải hình ảnh bị gián đoạn.",
                  502,
                ),
              );
            }
          });
        },
      );

      req.on("timeout", () => {
        req.destroy();
        reject(
          new ImageFetchError(
            "FETCH_TIMEOUT",
            "Quá thời gian chờ tải hình ảnh (8 giây).",
            504,
          ),
        );
      });

      req.on("error", (err) => {
        if (err instanceof ImageFetchError) {
          reject(err);
        } else {
          reject(
            new ImageFetchError(
              "SOURCE_UNAVAILABLE",
              "Không thể kết nối tới nguồn hình ảnh.",
              502,
            ),
          );
        }
      });

      req.end();
    });
  }
}

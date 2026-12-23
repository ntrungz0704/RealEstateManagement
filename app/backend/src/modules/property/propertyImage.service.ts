import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyImages,
  propertyMedia,
  type PropertyImageRow,
} from "../../core/db/schema.js";
import { AppError } from "../../core/errors/errorHandler.js";

export const IMAGE_ORIGIN_TYPES = [
  "USER_UPLOADED",
  "OWNER_PROVIDED",
  "EXTERNAL_DISCOVERED",
  "PARTNER_FEED",
] as const;
export type ImageOriginType = (typeof IMAGE_ORIGIN_TYPES)[number];

export const IMAGE_ROLES = [
  "EXTERIOR",
  "INTERIOR",
  "FLOORPLAN",
  "LEGAL_DOC",
  "GENERAL",
] as const;
export type ImageRole = (typeof IMAGE_ROLES)[number];

export const IMAGE_STATUSES = [
  "ACTIVE",
  "BROKEN",
  "EXPIRED",
  "BLOCKED",
  "REMOVED",
] as const;
export type ImageStatus = (typeof IMAGE_STATUSES)[number];

export const IMAGE_AUTH_STATUSES = [
  "VERIFIED_ALLOWED",
  "ALLOWED_WITH_CONDITIONS",
  "PERMISSION_REQUIRED",
  "NOT_ALLOWED",
  "UNKNOWN",
] as const;
export type ImageAuthStatus = (typeof IMAGE_AUTH_STATUSES)[number];

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
]);

const PRIVATE_HOST_REGEX =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?::\]?|\[?f[cd][0-9a-f]{2}:.*\]?|\[?fe[89ab][0-9a-f]:.*\]?|\[?::ffff:.*\]?)$/i;

const NUMERIC_IP_REGEX = /^(\d+|0x[0-9a-f]+|0[0-7]+)$/i;

/**
 * Normalizes and validates an external image URL (Phase 1: syntax + hostname/IP validation only).
 * Enforces HTTPS-only, rejects credentials, private/loopback/link-local IPv4 & IPv6 hosts,
 * IPv4-mapped IPv6, numeric IP representations, and internal hostnames; strips tracking params.
 * Note: DNS resolution & connection-time DNS rebinding protection apply when server-side
 * image fetching is introduced in WP-IMAGE-01C/01D.
 */
export function normalizeExternalImageUrl(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_HOST_REGEX.test(host) || NUMERIC_IP_REGEX.test(host)) {
      return null;
    }
    if (parsed.username || parsed.password) return null;

    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface UnifiedPropertyImageItem {
  id: string;
  recordSource: "LOCAL_MEDIA" | "IMAGE_REF";
  propertyId: string;
  originType: ImageOriginType;
  imageRole: ImageRole;
  status: ImageStatus;
  isPrimary: boolean;
  displayOrder: number;
  authorizationStatus: ImageAuthStatus;
  displayPermission: ImageAuthStatus;
  retentionPermission: ImageAuthStatus;
  canDisplayImage: boolean;
  canUseForMarketing: boolean;
  localUrl: string | null;
  originalUrl: string | null;
  sourceListingUrl: string | null;
  attributionText: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
}

export interface PrimaryThumbnailSummary {
  propertyId: string;
  thumbnailUrl: string | null;
  originType: ImageOriginType | null;
  authorizationStatus: ImageAuthStatus | null;
  totalCount: number;
  displayableCount: number;
  pendingPermissionCount: number;
  unavailableCount: number;
}

export class PropertyImageService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  /**
   * Idempotently registers user-approved external image references discovered from Single URL scan.
   * Defaults to PERMISSION_REQUIRED (never silently approved) and isPrimary = false.
   */
  async registerDiscoveredImages(params: {
    propertyId: string;
    sourceId?: string | null;
    sourceRecordId?: string | null;
    sourceListingUrl: string;
    imageUrls: string[];
    attributionText?: string | null;
    extractionMethod?: string;
  }): Promise<{ inserted: number; skipped: number; items: PropertyImageRow[] }> {
    const now = new Date().toISOString();
    let inserted = 0;
    let skipped = 0;
    const items: PropertyImageRow[] = [];

    // Find current max display_order so we append without disrupting existing order
    const existing = await this.db
      .select({
        normalizedUrl: propertyImages.normalizedUrl,
        displayOrder: propertyImages.displayOrder,
      })
      .from(propertyImages)
      .where(
        and(
          eq(propertyImages.propertyId, params.propertyId),
          ne(propertyImages.status, "REMOVED"),
        ),
      );

    const existingUrlSet = new Set(
      existing.map((e) => e.normalizedUrl).filter((u): u is string => Boolean(u)),
    );
    let nextOrder =
      existing.reduce((max, e) => Math.max(max, e.displayOrder), -1) + 1;

    for (const raw of params.imageUrls) {
      const normalized = normalizeExternalImageUrl(raw);
      if (!normalized || existingUrlSet.has(normalized)) {
        skipped++;
        continue;
      }
      existingUrlSet.add(normalized);

      const id = randomUUID();
      const row: typeof propertyImages.$inferInsert = {
        id,
        propertyId: params.propertyId,
        sourceId: params.sourceId ?? null,
        sourceRecordId: params.sourceRecordId ?? null,
        localMediaId: null,
        originType: "EXTERNAL_DISCOVERED",
        originalUrl: raw.trim(),
        normalizedUrl: normalized,
        localAssetPath: null,
        cacheThumbPath: null,
        displayOrder: nextOrder++,
        isPrimary: false, // NEVER auto-assign primary on external discovery
        imageRole: "GENERAL",
        mimeType: null,
        width: null,
        height: null,
        fileSizeBytes: null,
        contentHashSha256: null,
        status: "ACTIVE",
        sourceListingUrl: params.sourceListingUrl,
        discoveredAt: now,
        extractionMethod: params.extractionMethod ?? "SINGLE_URL_SCAN",
        authorizationStatus: "PERMISSION_REQUIRED",
        displayPermission: "PERMISSION_REQUIRED",
        cachePermission: "PERMISSION_REQUIRED",
        retentionPermission: "NOT_ALLOWED",
        attributionText: params.attributionText ?? null,
        lastCheckedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await this.db.insert(propertyImages).values(row);
      const [saved] = await this.db
        .select()
        .from(propertyImages)
        .where(eq(propertyImages.id, id))
        .limit(1);
      if (saved) items.push(saved);
      inserted++;
    }

    return { inserted, skipped, items };
  }

  /**
   * Lists all images for a Property (local property_media + property_images references).
   */
  async listPropertyImages(
    propertyId: string,
  ): Promise<UnifiedPropertyImageItem[]> {
    const [localRows, refRows] = await Promise.all([
      this.db
        .select()
        .from(propertyMedia)
        .where(
          and(
            eq(propertyMedia.propertyId, propertyId),
            eq(propertyMedia.mediaType, "IMAGE"),
          ),
        )
        .orderBy(asc(propertyMedia.sortOrder), asc(propertyMedia.uploadedAt)),
      this.db
        .select()
        .from(propertyImages)
        .where(
          and(
            eq(propertyImages.propertyId, propertyId),
            ne(propertyImages.status, "REMOVED"),
          ),
        )
        .orderBy(asc(propertyImages.displayOrder), asc(propertyImages.createdAt)),
    ]);

    const localItems: UnifiedPropertyImageItem[] = localRows.map((m) => ({
      id: m.id,
      recordSource: "LOCAL_MEDIA",
      propertyId: m.propertyId,
      originType: "USER_UPLOADED",
      imageRole: (IMAGE_ROLES.includes(m.category as ImageRole)
        ? m.category
        : "GENERAL") as ImageRole,
      status: "ACTIVE",
      isPrimary: m.isPrimary,
      displayOrder: m.sortOrder,
      authorizationStatus: "VERIFIED_ALLOWED",
      displayPermission: "VERIFIED_ALLOWED",
      retentionPermission: "VERIFIED_ALLOWED",
      canDisplayImage: true,
      canUseForMarketing: true,
      localUrl: `/api/v1/properties/${m.propertyId}/media/${m.id}`,
      originalUrl: null,
      sourceListingUrl: null,
      attributionText: "Ảnh tải lên cục bộ",
      fileName: m.fileName,
      mimeType: m.mimeType,
      fileSizeBytes: m.fileSizeBytes,
      createdAt: m.uploadedAt,
    }));

    const refItems: UnifiedPropertyImageItem[] = refRows.map((r) => {
      const displayPerm = r.displayPermission as ImageAuthStatus;
      const authStatus = r.authorizationStatus as ImageAuthStatus;
      const canDisplay =
        r.status === "ACTIVE" &&
        (displayPerm === "VERIFIED_ALLOWED" ||
          displayPerm === "ALLOWED_WITH_CONDITIONS");
      const canMarket =
        r.status === "ACTIVE" && authStatus === "VERIFIED_ALLOWED";

      return {
        id: r.id,
        recordSource: "IMAGE_REF",
        propertyId: r.propertyId,
        originType: r.originType as ImageOriginType,
        imageRole: r.imageRole as ImageRole,
        status: r.status as ImageStatus,
        isPrimary: r.isPrimary,
        displayOrder: r.displayOrder,
        authorizationStatus: authStatus,
        displayPermission: displayPerm,
        retentionPermission: r.retentionPermission as ImageAuthStatus,
        canDisplayImage: canDisplay,
        canUseForMarketing: canMarket,
        localUrl: null,
        originalUrl: r.originalUrl,
        sourceListingUrl: r.sourceListingUrl,
        attributionText: r.attributionText,
        fileName: null,
        mimeType: r.mimeType,
        fileSizeBytes: r.fileSizeBytes,
        createdAt: r.createdAt,
      };
    });

    return [...localItems, ...refItems].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }

  /**
   * Batch-fetches eligible primary thumbnails AND real aggregated image counts
   * for a list of Property IDs in O(1) queries (2 indexed IN queries, zero N+1).
   * Returns thumbnails only for locally uploaded media or explicitly VERIFIED_ALLOWED primary refs.
   */
  async getPrimaryThumbnailsBatch(
    propertyIds: string[],
  ): Promise<Record<string, PrimaryThumbnailSummary>> {
    if (propertyIds.length === 0) return {};
    const uniqueIds = Array.from(new Set(propertyIds)).slice(0, 200);

    const [localRows, allRefs] = await Promise.all([
      this.db
        .select({
          id: propertyMedia.id,
          propertyId: propertyMedia.propertyId,
          isPrimary: propertyMedia.isPrimary,
          sortOrder: propertyMedia.sortOrder,
        })
        .from(propertyMedia)
        .where(
          and(
            inArray(propertyMedia.propertyId, uniqueIds),
            eq(propertyMedia.mediaType, "IMAGE"),
          ),
        )
        .orderBy(asc(propertyMedia.sortOrder)),
      this.db
        .select({
          id: propertyImages.id,
          propertyId: propertyImages.propertyId,
          originalUrl: propertyImages.originalUrl,
          originType: propertyImages.originType,
          authorizationStatus: propertyImages.authorizationStatus,
          displayPermission: propertyImages.displayPermission,
          status: propertyImages.status,
          isPrimary: propertyImages.isPrimary,
          displayOrder: propertyImages.displayOrder,
        })
        .from(propertyImages)
        .where(
          and(
            inArray(propertyImages.propertyId, uniqueIds),
            ne(propertyImages.status, "REMOVED"),
          ),
        )
        .orderBy(asc(propertyImages.displayOrder)),
    ]);

    const result: Record<string, PrimaryThumbnailSummary> = {};
    const ensure = (pid: string): PrimaryThumbnailSummary => {
      if (!result[pid]) {
        result[pid] = {
          propertyId: pid,
          thumbnailUrl: null,
          originType: null,
          authorizationStatus: null,
          totalCount: 0,
          displayableCount: 0,
          pendingPermissionCount: 0,
          unavailableCount: 0,
        };
      }
      return result[pid]!;
    };

    // 1. Local uploaded media (always displayable & authorized)
    for (const m of localRows) {
      const entry = ensure(m.propertyId);
      entry.totalCount++;
      entry.displayableCount++;
      if (!entry.thumbnailUrl || m.isPrimary) {
        entry.thumbnailUrl = `/api/v1/properties/${m.propertyId}/media/${m.id}`;
        entry.originType = "USER_UPLOADED";
        entry.authorizationStatus = "VERIFIED_ALLOWED";
      }
    }

    // 2. External image references (strictly permission-gated counts & primary thumbnail)
    for (const r of allRefs) {
      const entry = ensure(r.propertyId);
      entry.totalCount++;

      const isDisplayable =
        r.status === "ACTIVE" &&
        (r.displayPermission === "VERIFIED_ALLOWED" ||
          r.displayPermission === "ALLOWED_WITH_CONDITIONS");
      const isPending =
        r.status === "ACTIVE" &&
        (r.displayPermission === "PERMISSION_REQUIRED" ||
          r.displayPermission === "UNKNOWN");

      if (isDisplayable) {
        entry.displayableCount++;
        // Only use external ref as list thumbnail when explicitly marked primary + VERIFIED_ALLOWED
        if (
          !entry.thumbnailUrl &&
          r.isPrimary &&
          r.displayPermission === "VERIFIED_ALLOWED" &&
          r.originalUrl
        ) {
          entry.thumbnailUrl = `/api/v1/properties/${r.propertyId}/images/${r.id}/thumbnail?variant=list`;
          entry.originType = r.originType as ImageOriginType;
          entry.authorizationStatus = r.authorizationStatus as ImageAuthStatus;
        }
      } else if (isPending) {
        entry.pendingPermissionCount++;
      } else {
        entry.unavailableCount++;
      }
    }

    return result;
  }

  async setPrimaryImage(
    propertyId: string,
    imageId: string,
    recordSource: "LOCAL_MEDIA" | "IMAGE_REF",
  ): Promise<void> {
    const [prop] = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);
    if (!prop) {
      throw new AppError(404, "PROPERTY_NOT_FOUND", "Không tìm thấy bất động sản.");
    }

    // Clear existing primary flags across both tables for this property
    await this.db
      .update(propertyMedia)
      .set({ isPrimary: false })
      .where(eq(propertyMedia.propertyId, propertyId));
    await this.db
      .update(propertyImages)
      .set({ isPrimary: false, updatedAt: new Date().toISOString() })
      .where(eq(propertyImages.propertyId, propertyId));

    if (recordSource === "LOCAL_MEDIA") {
      await this.db
        .update(propertyMedia)
        .set({ isPrimary: true })
        .where(
          and(
            eq(propertyMedia.id, imageId),
            eq(propertyMedia.propertyId, propertyId),
          ),
        );
    } else {
      await this.db
        .update(propertyImages)
        .set({ isPrimary: true, updatedAt: new Date().toISOString() })
        .where(
          and(
            eq(propertyImages.id, imageId),
            eq(propertyImages.propertyId, propertyId),
          ),
        );
    }
  }

  async updateImageReference(
    propertyId: string,
    imageId: string,
    patch: {
      displayOrder?: number;
      imageRole?: ImageRole;
      status?: ImageStatus;
      displayPermission?: "ALLOWED" | "PERMISSION_REQUIRED" | "DENIED";
    },
  ): Promise<void> {
    const now = new Date().toISOString();
    const updates: Partial<typeof propertyImages.$inferInsert> = {
      updatedAt: now,
    };
    if (patch.displayOrder !== undefined) updates.displayOrder = patch.displayOrder;
    if (patch.imageRole !== undefined) updates.imageRole = patch.imageRole;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.displayPermission !== undefined) {
      updates.displayPermission = patch.displayPermission;
      if (patch.displayPermission === "ALLOWED") {
        updates.authorizationStatus = "AUTHORIZED";
      } else if (patch.displayPermission === "DENIED") {
        updates.authorizationStatus = "BLOCKED";
      } else {
        updates.authorizationStatus = "UNVERIFIED";
      }
    }

    await this.db
      .update(propertyImages)
      .set(updates)
      .where(
        and(
          eq(propertyImages.id, imageId),
          eq(propertyImages.propertyId, propertyId),
        ),
      );
  }

  async removeImageReference(propertyId: string, imageId: string): Promise<void> {
    await this.db
      .update(propertyImages)
      .set({
        status: "REMOVED",
        isPrimary: false,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(propertyImages.id, imageId),
          eq(propertyImages.propertyId, propertyId),
        ),
      );
  }
}

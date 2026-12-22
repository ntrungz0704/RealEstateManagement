import { eq, isNull, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyImages,
  propertyMedia,
  sourceRecords,
} from "../../core/db/schema.js";
import { parseImportImageUrls } from "../import/import.imageDiscovery.js";
import { PropertyImageService } from "./propertyImage.service.js";

export type LegacyRecoveryClassification =
  | "ALREADY_HAS_IMAGES"
  | "RECOVERABLE_FROM_EXISTING_URLS"
  | "RECOVERABLE_FROM_SOURCE"
  | "SOURCE_UNAVAILABLE"
  | "NOT_RECOVERABLE"
  | "NEEDS_MANUAL_REVIEW";

/**
 * Domains known to require broker authentication / login.
 * Never bypassed by automated recovery; routed to NEEDS_MANUAL_REVIEW.
 */
const AUTH_GATED_DOMAINS = new Set<string>([
  "proptech.thienkhoi.com",
]);

export interface ImageCoverageMetrics {
  totalProperties: number;
  propertiesWithDisplayableImages: number;
  propertiesWithAnyImages: number;
  propertiesWithoutImages: number;
  propertiesWithSourceUrl: number;
  totalDiscoveredImages: number;
  permissionRequiredImages: number;
  marketingEligibleImages: number;
  localMediaCount: number;
  domainBreakdown: Array<{
    domain: string;
    propertyCount: number;
    authGated: boolean;
  }>;
}

export interface LegacyRecoveryItem {
  propertyId: string;
  propertyCode: string;
  sourceId: string | null;
  sourceRecordId: string | null;
  sourceUrl: string | null;
  domain: string | null;
  classification: LegacyRecoveryClassification;
  existingImageCount: number;
  candidateImageUrls: string[];
  reason: string;
}

export interface LegacyRecoveryBatchResult {
  dryRun: boolean;
  processedCount: number;
  recoveredPropertiesCount: number;
  insertedImagesCount: number;
  skippedImagesCount: number;
  needsManualReviewCount: number;
  failedCount: number;
  items: Array<{
    propertyId: string;
    classification: LegacyRecoveryClassification;
    inserted: number;
    skipped: number;
    errorCode?: string;
  }>;
}

function extractDomain(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    return new URL(rawUrl.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function extractUrlsFromRawPayload(rawPayloadJson: string | null): string[] {
  if (!rawPayloadJson) return [];
  try {
    const parsed = JSON.parse(rawPayloadJson) as Record<string, unknown>;
    const collected: string[] = [];
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val !== "string" || !val.trim()) continue;
      if (/(image|img|anh|ảnh|photo|hinh|hình)/i.test(key)) {
        const res = parseImportImageUrls(val);
        collected.push(...res.validUrls);
      }
    }
    return Array.from(new Set(collected)).slice(0, 10);
  } catch {
    return [];
  }
}

export class ImageRecoveryService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  async getCoverageMetrics(): Promise<ImageCoverageMetrics> {
    const activeProps = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(isNull(properties.deletedAt));
    const totalProperties = activeProps.length;

    const allImages = await this.db.select().from(propertyImages);
    const allLocalMedia = await this.db.select().from(propertyMedia);
    const allSrcRecords = await this.db
      .select({
        propertyId: sourceRecords.propertyId,
        externalUrl: sourceRecords.externalUrl,
      })
      .from(sourceRecords);

    const propsWithAny = new Set<string>();
    const propsWithDisplayable = new Set<string>();
    let permissionRequiredImages = 0;
    let marketingEligibleImages = 0;

    for (const m of allLocalMedia) {
      propsWithAny.add(m.propertyId);
      propsWithDisplayable.add(m.propertyId);
      marketingEligibleImages++;
    }

    for (const img of allImages) {
      if (img.status === "REMOVED") continue;
      propsWithAny.add(img.propertyId);
      if (img.displayPermission === "ALLOWED") {
        propsWithDisplayable.add(img.propertyId);
      }
      if (img.authorizationStatus === "PERMISSION_REQUIRED") {
        permissionRequiredImages++;
      }
      if (
        img.authorizationStatus === "ALLOWED" &&
        img.commercialReusePermission === "ALLOWED"
      ) {
        marketingEligibleImages++;
      }
    }

    const propsWithSourceUrl = new Set<string>();
    const domainSets = new Map<string, Set<string>>();

    for (const sr of allSrcRecords) {
      if (!sr.propertyId || !sr.externalUrl?.trim()) continue;
      propsWithSourceUrl.add(sr.propertyId);
      const dom = extractDomain(sr.externalUrl) ?? "INVALID_URL";
      let set = domainSets.get(dom);
      if (!set) {
        set = new Set<string>();
        domainSets.set(dom, set);
      }
      set.add(sr.propertyId);
    }

    const domainBreakdown = Array.from(domainSets.entries())
      .map(([domain, set]) => ({
        domain,
        propertyCount: set.size,
        authGated: AUTH_GATED_DOMAINS.has(domain),
      }))
      .sort((a, b) => b.propertyCount - a.propertyCount);

    return {
      totalProperties,
      propertiesWithDisplayableImages: propsWithDisplayable.size,
      propertiesWithAnyImages: propsWithAny.size,
      propertiesWithoutImages: Math.max(0, totalProperties - propsWithAny.size),
      propertiesWithSourceUrl: propsWithSourceUrl.size,
      totalDiscoveredImages: allImages.filter((i) => i.status !== "REMOVED")
        .length,
      permissionRequiredImages,
      marketingEligibleImages,
      localMediaCount: allLocalMedia.length,
      domainBreakdown,
    };
  }

  async analyzeLegacyInventory(options?: {
    limit?: number;
    offset?: number;
    domain?: string;
  }): Promise<{
    totalScanned: number;
    summary: Record<LegacyRecoveryClassification, number>;
    items: LegacyRecoveryItem[];
  }> {
    const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
    const offset = Math.max(options?.offset ?? 0, 0);

    const propRows = await this.db
      .select({ id: properties.id, code: properties.code })
      .from(properties)
      .where(isNull(properties.deletedAt))
      .limit(limit)
      .offset(offset);

    const summary: Record<LegacyRecoveryClassification, number> = {
      ALREADY_HAS_IMAGES: 0,
      RECOVERABLE_FROM_EXISTING_URLS: 0,
      RECOVERABLE_FROM_SOURCE: 0,
      SOURCE_UNAVAILABLE: 0,
      NOT_RECOVERABLE: 0,
      NEEDS_MANUAL_REVIEW: 0,
    };

    const items: LegacyRecoveryItem[] = [];

    for (const prop of propRows) {
      const [imgCountRow] = await this.db
        .select({ cnt: sql<number>`count(*)` })
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, prop.id));
      const [mediaCountRow] = await this.db
        .select({ cnt: sql<number>`count(*)` })
        .from(propertyMedia)
        .where(eq(propertyMedia.propertyId, prop.id));

      const existingImageCount =
        Number(imgCountRow?.cnt ?? 0) + Number(mediaCountRow?.cnt ?? 0);

      const srcRows = await this.db
        .select()
        .from(sourceRecords)
        .where(eq(sourceRecords.propertyId, prop.id));

      const primarySrc = srcRows[0] ?? null;
      const sourceUrl = primarySrc?.externalUrl?.trim() || null;
      const domain = extractDomain(sourceUrl);

      if (options?.domain && domain !== options.domain.toLowerCase()) {
        continue;
      }

      if (existingImageCount > 0) {
        summary.ALREADY_HAS_IMAGES++;
        items.push({
          propertyId: prop.id,
          propertyCode: prop.code,
          sourceId: primarySrc?.sourceId ?? null,
          sourceRecordId: primarySrc?.id ?? null,
          sourceUrl,
          domain,
          classification: "ALREADY_HAS_IMAGES",
          existingImageCount,
          candidateImageUrls: [],
          reason: "BĐS đã có hình ảnh trong hệ thống.",
        });
        continue;
      }

      const payloadUrls = primarySrc
        ? extractUrlsFromRawPayload(primarySrc.rawPayload)
        : [];
      if (payloadUrls.length > 0) {
        summary.RECOVERABLE_FROM_EXISTING_URLS++;
        items.push({
          propertyId: prop.id,
          propertyCode: prop.code,
          sourceId: primarySrc?.sourceId ?? null,
          sourceRecordId: primarySrc?.id ?? null,
          sourceUrl,
          domain,
          classification: "RECOVERABLE_FROM_EXISTING_URLS",
          existingImageCount: 0,
          candidateImageUrls: payloadUrls,
          reason: `Tìm thấy ${payloadUrls.length} URL ảnh hợp lệ trong raw_payload đã lưu.`,
        });
        continue;
      }

      if (!sourceUrl || !domain) {
        summary.NOT_RECOVERABLE++;
        items.push({
          propertyId: prop.id,
          propertyCode: prop.code,
          sourceId: primarySrc?.sourceId ?? null,
          sourceRecordId: primarySrc?.id ?? null,
          sourceUrl,
          domain,
          classification: "NOT_RECOVERABLE",
          existingImageCount: 0,
          candidateImageUrls: [],
          reason: "Không có URL nguồn hợp lệ để khôi phục ảnh.",
        });
        continue;
      }

      if (AUTH_GATED_DOMAINS.has(domain)) {
        summary.NEEDS_MANUAL_REVIEW++;
        items.push({
          propertyId: prop.id,
          propertyCode: prop.code,
          sourceId: primarySrc?.sourceId ?? null,
          sourceRecordId: primarySrc?.id ?? null,
          sourceUrl,
          domain,
          classification: "NEEDS_MANUAL_REVIEW",
          existingImageCount: 0,
          candidateImageUrls: [],
          reason: `Domain ${domain} yêu cầu đăng nhập — không tự động vượt tường xác thực.`,
        });
        continue;
      }

      summary.RECOVERABLE_FROM_SOURCE++;
      items.push({
        propertyId: prop.id,
        propertyCode: prop.code,
        sourceId: primarySrc?.sourceId ?? null,
        sourceRecordId: primarySrc?.id ?? null,
        sourceUrl,
        domain,
        classification: "RECOVERABLE_FROM_SOURCE",
        existingImageCount: 0,
        candidateImageUrls: [],
        reason: `Có URL nguồn công khai (${domain}) đủ điều kiện quét lại bằng adapter.`,
      });
    }

    return { totalScanned: items.length, summary, items };
  }

  /**
   * Bounded, idempotent legacy recovery from already-stored raw_payload URLs.
   * Defaults to dryRun = true so production data is never mutated without explicit opt-in.
   */
  async recoverBatch(options?: {
    dryRun?: boolean;
    limit?: number;
    offset?: number;
    domain?: string;
  }): Promise<LegacyRecoveryBatchResult> {
    const dryRun = options?.dryRun ?? true;
    const analysis = await this.analyzeLegacyInventory({
      limit: options?.limit,
      offset: options?.offset,
      domain: options?.domain,
    });

    const imgSvc = new PropertyImageService(this.db);
    let recoveredPropertiesCount = 0;
    let insertedImagesCount = 0;
    let skippedImagesCount = 0;
    let needsManualReviewCount = 0;
    let failedCount = 0;
    const itemResults: LegacyRecoveryBatchResult["items"] = [];

    for (const item of analysis.items) {
      if (item.classification === "NEEDS_MANUAL_REVIEW") {
        needsManualReviewCount++;
        itemResults.push({
          propertyId: item.propertyId,
          classification: item.classification,
          inserted: 0,
          skipped: 0,
        });
        continue;
      }

      if (
        item.classification !== "RECOVERABLE_FROM_EXISTING_URLS" ||
        item.candidateImageUrls.length === 0
      ) {
        itemResults.push({
          propertyId: item.propertyId,
          classification: item.classification,
          inserted: 0,
          skipped: 0,
        });
        continue;
      }

      if (dryRun) {
        recoveredPropertiesCount++;
        insertedImagesCount += item.candidateImageUrls.length;
        itemResults.push({
          propertyId: item.propertyId,
          classification: item.classification,
          inserted: item.candidateImageUrls.length,
          skipped: 0,
        });
        continue;
      }

      try {
        const res = await imgSvc.registerDiscoveredImages({
          propertyId: item.propertyId,
          sourceId: item.sourceId,
          sourceRecordId: item.sourceRecordId,
          sourceListingUrl: item.sourceUrl ?? "",
          imageUrls: item.candidateImageUrls,
          extractionMethod: "LEGACY_PAYLOAD_RECOVERY",
        });
        if (res.inserted > 0) recoveredPropertiesCount++;
        insertedImagesCount += res.inserted;
        skippedImagesCount += res.skipped;
        itemResults.push({
          propertyId: item.propertyId,
          classification: item.classification,
          inserted: res.inserted,
          skipped: res.skipped,
        });
      } catch (err: unknown) {
        failedCount++;
        const errorCode =
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          typeof (err as { code?: unknown }).code === "string"
            ? (err as { code: string }).code
            : "RECOVERY_PERSIST_FAILED";
        itemResults.push({
          propertyId: item.propertyId,
          classification: item.classification,
          inserted: 0,
          skipped: 0,
          errorCode,
        });
      }
    }

    return {
      dryRun,
      processedCount: analysis.items.length,
      recoveredPropertiesCount,
      insertedImagesCount,
      skippedImagesCount,
      needsManualReviewCount,
      failedCount,
      items: itemResults,
    };
  }
}

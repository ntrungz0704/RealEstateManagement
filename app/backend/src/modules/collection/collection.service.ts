import { createHash, randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyHistory,
  propertyLocations,
  propertySequences,
  propertySources,
  propertyTypeConfigs,
  sourceRecords,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import type { DuplicateService } from "../duplicate/duplicate.service.js";
import type { NormalizedPropertyPayload } from "../import/import.types.js";
import {
  normalizeExternalImageUrl,
  PropertyImageService,
} from "../property/propertyImage.service.js";
import {
  AdapterRegistry,
  type RawExtractedListing,
} from "./adapter.interface.js";
import { GenericHtmlAdapter } from "./generic-html.adapter.js";
import { NhaTotAdapter } from "./nhatot.adapter.js";
import { BatdongsanAdapter } from "./batdongsan.adapter.js";
import {
  normalizeExtractedListing,
  type NormalizedCollectedProperty,
} from "./collection.normalizer.js";
import {
  secureFetchHtml,
  UrlSecurityError,
  validatePublicUrl,
  type SecureFetchOptions,
} from "./url-security.js";

export class CollectionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "CollectionError";
  }
}

export interface DuplicateCandidateSummary {
  propertyId: string;
  code: string;
  title: string;
  priceVnd: number | null;
  areaSqm: number | null;
  availabilityStatus: string;
}

export interface ScanUrlResult {
  finalUrl: string;
  adapterId: string;
  adapterName: string;
  extracted: RawExtractedListing;
  normalized: NormalizedCollectedProperty;
  hasExtractedData: boolean;
  duplicate: {
    classification: "HIGH" | "MEDIUM" | "LOW";
    score: number | null;
    reason: string;
    signals: string[];
    candidate: DuplicateCandidateSummary | null;
  };
}

export interface ConfirmCreateInput {
  sourceUrl: string;
  sourceId?: string | null;
  title: string;
  transactionType: "SALE" | "RENT";
  propertyTypeCode: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  fullAddress?: string | null;
  notes?: string | null;
  rawExtracted?: Record<string, unknown> | null;
  approvedImageUrls?: string[];
  idempotencyKey?: string | null;
}

export interface ConfirmLinkInput {
  sourceUrl: string;
  sourceId?: string | null;
  propertyId: string;
  rawExtracted?: Record<string, unknown> | null;
  normalizedPayload?: Record<string, unknown> | null;
  approvedImageUrls?: string[];
  idempotencyKey?: string | null;
}

export class CollectionService {
  private readonly registry: AdapterRegistry;
  private readonly idempotencyCache = new Map<
    string,
    { payloadHash: string; result: unknown; expiresAt: number }
  >();

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly duplicateService: DuplicateService,
    private readonly fetchOptions: SecureFetchOptions = {},
    private readonly clock: () => Date = () => new Date(),
  ) {
    this.registry = new AdapterRegistry(new GenericHtmlAdapter());
    this.registry.register(new NhaTotAdapter());
    this.registry.register(new BatdongsanAdapter());
  }

  getAdapterRegistry(): AdapterRegistry {
    return this.registry;
  }

  private hashPayload(payload: unknown): string {
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  private getCachedIdempotency<T>(
    key: string | null | undefined,
    payloadHash: string,
  ): T | null {
    if (!key) return null;
    const now = this.clock().getTime();
    const hit = this.idempotencyCache.get(key);
    if (hit && hit.expiresAt > now) {
      if (hit.payloadHash !== payloadHash) {
        throw new CollectionError(
          "IDEMPOTENCY_KEY_CONFLICT",
          "Idempotency key đã được sử dụng cho một yêu cầu với dữ liệu khác.",
          409,
        );
      }
      return hit.result as T;
    }
    if (hit) this.idempotencyCache.delete(key);
    return null;
  }

  private setCachedIdempotency(
    key: string | null | undefined,
    payloadHash: string,
    result: unknown,
  ): void {
    if (!key) return;
    const now = this.clock().getTime();
    this.idempotencyCache.set(key, {
      payloadHash,
      result,
      expiresAt: now + 10 * 60 * 1000, // 10 minutes
    });
  }

  async ingestFromExtension(input: {
    sourceUrl: string;
    adapterId: string;
    adapterName: string;
    sourceId?: string | null;
    extracted: {
      sourceListingId?: string | null;
      title?: string | null;
      priceRaw?: string | null;
      areaRaw?: string | null;
      addressRaw?: string | null;
      provinceRaw?: string | null;
      districtRaw?: string | null;
      wardRaw?: string | null;
      transactionTypeRaw?: string | null;
      propertyTypeRaw?: string | null;
      description?: string | null;
      imageUrls?: string[];
    };
  }): Promise<ScanUrlResult> {
    const parsedUrl = validatePublicUrl(input.sourceUrl);
    if (parsedUrl.protocol !== "https:") {
      throw new UrlSecurityError(
        "INVALID_URL",
        "Chỉ chấp nhận URL công khai sử dụng giao thức HTTPS.",
        400,
      );
    }

    // Server-side adapter <-> source hostname binding (never trust client adapterId blindly)
    const host = parsedUrl.hostname.toLowerCase().trim().replace(/\.+$/, "");
    const isHostAllowedForAdapter = (adapterId: string, h: string): boolean => {
      if (adapterId === "nhatot-ext-v1") {
        return h === "nhatot.com" || h.endsWith(".nhatot.com") || h === "nha.chotot.com";
      }
      if (adapterId === "batdongsan-ext-v1") {
        return h === "batdongsan.com.vn" || h.endsWith(".batdongsan.com.vn");
      }
      return false;
    };
    if (input.adapterId !== "nhatot-ext-v1" && input.adapterId !== "batdongsan-ext-v1") {
      throw new CollectionError(
        "UNSUPPORTED_WEBSITE",
        `Adapter "${input.adapterId}" không được hỗ trợ trên máy chủ.`,
        400,
      );
    }
    if (!isHostAllowedForAdapter(input.adapterId, host)) {
      throw new CollectionError(
        "ADAPTER_HOST_MISMATCH",
        `URL nguồn (${host}) không khớp với adapter đã khai báo (${input.adapterId}).`,
        400,
      );
    }

    const cleanImages = (input.extracted.imageUrls ?? [])
      .filter((u) => {
        try {
          const p = new URL(u);
          return p.protocol === "https:";
        } catch {
          return false;
        }
      })
      .slice(0, 20);

    const extractedListing: RawExtractedListing = {
      adapterId: input.adapterId,
      adapterName: input.adapterName,
      sourceUrl: parsedUrl.toString(),
      sourceListingId: {
        value: input.extracted.sourceListingId ?? null,
        method: input.extracted.sourceListingId ? "semantic-html" : "not-found",
      },
      title: {
        value: input.extracted.title ?? null,
        method: input.extracted.title ? "semantic-html" : "not-found",
      },
      priceRaw: {
        value: input.extracted.priceRaw ?? null,
        method: input.extracted.priceRaw ? "semantic-html" : "not-found",
      },
      areaRaw: {
        value: input.extracted.areaRaw ?? null,
        method: input.extracted.areaRaw ? "semantic-html" : "not-found",
      },
      addressRaw: {
        value: input.extracted.addressRaw ?? null,
        method: input.extracted.addressRaw ? "semantic-html" : "not-found",
      },
      provinceRaw: {
        value: input.extracted.provinceRaw ?? null,
        method: input.extracted.provinceRaw ? "semantic-html" : "not-found",
      },
      districtRaw: {
        value: input.extracted.districtRaw ?? null,
        method: input.extracted.districtRaw ? "semantic-html" : "not-found",
      },
      wardRaw: {
        value: input.extracted.wardRaw ?? null,
        method: input.extracted.wardRaw ? "semantic-html" : "not-found",
      },
      streetRaw: { value: null, method: "not-found" },
      transactionTypeRaw: {
        value: input.extracted.transactionTypeRaw ?? null,
        method: input.extracted.transactionTypeRaw ? "semantic-html" : "not-found",
      },
      propertyTypeRaw: {
        value: input.extracted.propertyTypeRaw ?? null,
        method: input.extracted.propertyTypeRaw ? "semantic-html" : "not-found",
      },
      description: {
        value: input.extracted.description ?? null,
        method: input.extracted.description ? "semantic-html" : "not-found",
      },
      contactNameRaw: { value: null, method: "not-found" },
      contactPhoneRaw: { value: null, method: "not-found" },
      imageUrls: cleanImages,
    };

    const normalized = normalizeExtractedListing(extractedListing);
    const hasExtractedData = Boolean(
      normalized.title ||
        normalized.priceVnd !== null ||
        normalized.areaSqm !== null ||
        normalized.fullAddress,
    );

    const payloadForDup: NormalizedPropertyPayload = {
      title: normalized.title ?? "",
      transactionType: normalized.transactionType ?? "SALE",
      propertyTypeCode: normalized.propertyTypeCode ?? "TOWNHOUSE",
      priceVnd: normalized.priceVnd,
      areaSqm: normalized.areaSqm,
      addressLine: normalized.fullAddress,
      ward: normalized.ward,
      district: normalized.district,
      province: normalized.province,
      availabilityStatus: "NEWLY_COLLECTED",
      verificationStatus: "UNVERIFIED",
      notes: normalized.notes ?? "",
      externalUrl: normalized.sourceUrl,
      customFields: [],
    };

    const decision = await this.duplicateService.evaluate(
      payloadForDup,
      input.sourceId ?? "browser-extension-ingest",
    );

    let classification: "HIGH" | "MEDIUM" | "LOW" = "LOW";
    let matchedId: string | null = null;
    let score: number | null = null;
    let signals: string[] = [];
    let reason = "Không phát hiện bất động sản trùng lặp.";

    if (decision.decision === "AUTO_MERGED" && decision.matchedPropertyId) {
      classification = "HIGH";
      matchedId = decision.matchedPropertyId;
      reason =
        "Độ tương đồng cao (HIGH — TQ-01). Đề xuất liên kết với BĐS hiện có sau khi bạn xác nhận.";
    } else if (
      decision.decision === "PENDING_REVIEW" &&
      decision.candidatePropertyId
    ) {
      classification = "MEDIUM";
      matchedId = decision.candidatePropertyId;
      score = decision.score ?? null;
      signals = decision.signals ?? [];
      reason =
        decision.reason ??
        "Phát hiện khả năng trùng lặp mức trung bình (MEDIUM — TQ-01). Cần kiểm tra thủ công.";
    }

    let candidate: DuplicateCandidateSummary | null = null;
    if (matchedId) {
      const [prop] = await this.db
        .select({
          propertyId: properties.id,
          code: properties.code,
          title: properties.title,
          priceVnd: properties.priceVnd,
          areaSqm: properties.areaSqm,
          availabilityStatus: properties.availabilityStatus,
        })
        .from(properties)
        .where(and(eq(properties.id, matchedId), isNull(properties.deletedAt)))
        .limit(1);
      if (prop) candidate = prop;
    }

    return {
      finalUrl: parsedUrl.toString(),
      adapterId: input.adapterId,
      adapterName: input.adapterName,
      extracted: extractedListing,
      normalized,
      hasExtractedData,
      duplicate: {
        classification,
        score,
        reason,
        signals,
        candidate,
      },
    };
  }

  async scanUrl(
    rawUrl: string,
    sourceId?: string | null,
  ): Promise<ScanUrlResult> {
    const fetched = await secureFetchHtml(rawUrl, this.fetchOptions);
    const parsedFinalUrl = new URL(fetched.finalUrl);
    const adapter = this.registry.resolve(parsedFinalUrl);
    let extracted: ReturnType<typeof adapter.extract>;
    try {
      extracted = adapter.extract(fetched.html, parsedFinalUrl);
    } catch {
      throw new CollectionError(
        "PARSE_FAILED",
        "Không thể phân tích cấu trúc dữ liệu từ trang web nguồn.",
        422,
      );
    }
    const normalized = normalizeExtractedListing(extracted);

    const hasExtractedData = Boolean(
      normalized.title ||
        normalized.priceVnd !== null ||
        normalized.areaSqm !== null ||
        normalized.fullAddress,
    );

    const payloadForDup: NormalizedPropertyPayload = {
      title: normalized.title ?? "",
      transactionType: normalized.transactionType ?? "SALE",
      propertyTypeCode: normalized.propertyTypeCode ?? "TOWNHOUSE",
      priceVnd: normalized.priceVnd,
      areaSqm: normalized.areaSqm,
      addressLine: normalized.fullAddress,
      ward: normalized.ward,
      district: normalized.district,
      province: normalized.province,
      availabilityStatus: "NEWLY_COLLECTED",
      verificationStatus: "UNVERIFIED",
      notes: normalized.notes ?? "",
      externalUrl: normalized.sourceUrl,
      customFields: [],
    };

    const decision = await this.duplicateService.evaluate(
      payloadForDup,
      sourceId ?? "url-collection-preview",
    );

    let classification: "HIGH" | "MEDIUM" | "LOW" = "LOW";
    let matchedId: string | null = null;
    let score: number | null = null;
    let signals: string[] = [];
    let reason = "Không phát hiện bất động sản trùng lặp.";

    if (decision.decision === "AUTO_MERGED" && decision.matchedPropertyId) {
      // OD-08-05: Never auto-merge or auto-link; present HIGH as suggestion requiring human confirmation
      classification = "HIGH";
      matchedId = decision.matchedPropertyId;
      score = null;
      reason =
        "Độ tương đồng cao (HIGH — TQ-01). Đề xuất liên kết với BĐS hiện có sau khi bạn xác nhận.";
    } else if (
      decision.decision === "PENDING_REVIEW" &&
      decision.candidatePropertyId
    ) {
      classification = "MEDIUM";
      matchedId = decision.candidatePropertyId;
      score = decision.score ?? null;
      signals = decision.signals ?? [];
      reason =
        decision.reason ??
        "Phát hiện khả năng trùng lặp mức trung bình (MEDIUM — TQ-01). Cần kiểm tra thủ công.";
    }

    let candidate: DuplicateCandidateSummary | null = null;
    if (matchedId) {
      const [prop] = await this.db
        .select({
          propertyId: properties.id,
          code: properties.code,
          title: properties.title,
          priceVnd: properties.priceVnd,
          areaSqm: properties.areaSqm,
          availabilityStatus: properties.availabilityStatus,
        })
        .from(properties)
        .where(and(eq(properties.id, matchedId), isNull(properties.deletedAt)))
        .limit(1);
      if (prop) candidate = prop;
    }

    return {
      finalUrl: fetched.finalUrl,
      adapterId: adapter.id,
      adapterName: adapter.name,
      extracted,
      normalized,
      hasExtractedData,
      duplicate: {
        classification,
        score,
        reason,
        signals,
        candidate,
      },
    };
  }

  private async resolveOrCreateDefaultSource(
    tx: LibSQLDatabase<typeof schema>,
    requestedSourceId?: string | null,
  ): Promise<string> {
    if (requestedSourceId && requestedSourceId.trim().length > 0) {
      const [existing] = await tx
        .select({ id: propertySources.id })
        .from(propertySources)
        .where(
          and(
            eq(propertySources.id, requestedSourceId.trim()),
            isNull(propertySources.deletedAt),
          ),
        )
        .limit(1);
      if (!existing) {
        throw new CollectionError(
          "SOURCE_NOT_FOUND",
          "Nguồn hàng đã chọn không tồn tại.",
          404,
        );
      }
      return existing.id;
    }

    const defaultName = "Thu thập từ URL";
    const [existingDefault] = await tx
      .select({ id: propertySources.id })
      .from(propertySources)
      .where(
        and(
          eq(propertySources.name, defaultName),
          isNull(propertySources.deletedAt),
        ),
      )
      .limit(1);
    if (existingDefault) return existingDefault.id;

    const nowIso = this.clock().toISOString();
    const id = randomUUID();
    await tx.insert(propertySources).values({
      id,
      name: defaultName,
      sourceType: "WEBSITE",
      notes: "Nguồn mặc định cho tính năng thu thập URL (WP-08).",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return id;
  }

  async confirmCreate(input: ConfirmCreateInput): Promise<{
    propertyId: string;
    propertyCode: string;
    sourceRecordId: string;
    idempotentReplay: boolean;
  }> {
    const payloadHash = this.hashPayload({
      op: "create",
      sourceUrl: input.sourceUrl,
      title: input.title,
      transactionType: input.transactionType,
      propertyTypeCode: input.propertyTypeCode,
      priceVnd: input.priceVnd ?? null,
      areaSqm: input.areaSqm ?? null,
    });
    const cached = this.getCachedIdempotency<{
      propertyId: string;
      propertyCode: string;
      sourceRecordId: string;
    }>(input.idempotencyKey, payloadHash);
    if (cached) {
      return { ...cached, idempotentReplay: true };
    }

    const normalizedUrl = validatePublicUrl(input.sourceUrl).toString();
    const title = input.title.trim();
    if (!title) {
      throw new CollectionError(
        "VALIDATION_ERROR",
        "Tiêu đề bất động sản là bắt buộc.",
        400,
      );
    }

    const result = await withDbTransaction(this.db, async () => {
      const tx = this.db;
      const [validType] = await tx
        .select({ code: propertyTypeConfigs.code })
        .from(propertyTypeConfigs)
        .where(eq(propertyTypeConfigs.code, input.propertyTypeCode))
        .limit(1);
      if (!validType) {
        throw new CollectionError(
          "INVALID_PROPERTY_TYPE",
          "Loại hình bất động sản không hợp lệ.",
          400,
        );
      }

      const sourceId = await this.resolveOrCreateDefaultSource(
        tx,
        input.sourceId,
      );

      // Generate unique BDS-* code
      const existingProps = await tx
        .select({ code: properties.code })
        .from(properties);
      let maxNum = 0;
      for (const p of existingProps) {
        const m = /^BDS-(\d+)$/.exec(p.code);
        if (m?.[1]) {
          const n = Number(m[1]);
          if (n > maxNum) maxNum = n;
        }
      }
      const nextNum = maxNum + 1;
      const propertyCode = `BDS-${String(nextNum).padStart(4, "0")}`;
      await tx
        .insert(propertySequences)
        .values({ name: "BDS", nextVal: nextNum + 1 })
        .onConflictDoUpdate({
          target: propertySequences.name,
          set: {
            nextVal: sql`CASE WHEN ${propertySequences.nextVal} < ${nextNum + 1} THEN ${nextNum + 1} ELSE ${propertySequences.nextVal} END`,
          },
        });
      const propertyId = randomUUID();
      const sourceRecordId = randomUUID();
      const nowIso = this.clock().toISOString();

      await tx.insert(properties).values({
        id: propertyId,
        code: propertyCode,
        title,
        transactionType: input.transactionType,
        propertyTypeCode: input.propertyTypeCode,
        priceVnd: input.priceVnd ?? null,
        areaSqm: input.areaSqm ?? null,
        availabilityStatus: "NEWLY_COLLECTED",
        verificationStatus: "UNVERIFIED",
        sourceId,
        notes: input.notes?.trim() ?? "",
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (
        input.province ||
        input.district ||
        input.ward ||
        input.street ||
        input.fullAddress
      ) {
        await tx.insert(propertyLocations).values({
          id: randomUUID(),
          propertyId,
          province: input.province?.trim() || null,
          district: input.district?.trim() || null,
          ward: input.ward?.trim() || null,
          street: input.street?.trim() || null,
          fullAddress: input.fullAddress?.trim() || null,
        });
      }

      await tx.insert(propertyHistory).values({
        id: randomUUID(),
        propertyId,
        fieldName: "PropertyCreated",
        oldValue: null,
        newValue: propertyCode,
        changeReason: "Thu thập từ URL (WP-08)",
        changedAt: nowIso,
      });

      await tx.insert(sourceRecords).values({
        id: sourceRecordId,
        sourceId,
        propertyId,
        externalUrl: normalizedUrl,
        rawPayload: JSON.stringify(input.rawExtracted ?? { sourceUrl: normalizedUrl }),
        normalizedPayload: JSON.stringify({
          title,
          transactionType: input.transactionType,
          propertyTypeCode: input.propertyTypeCode,
          priceVnd: input.priceVnd ?? null,
          areaSqm: input.areaSqm ?? null,
          fullAddress: input.fullAddress ?? null,
        }),
        status: "LINKED",
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      return { propertyId, propertyCode, sourceRecordId };
    });

    if (input.approvedImageUrls && input.approvedImageUrls.length > 0) {
      const allowedFromScan = Array.isArray(input.rawExtracted?.imageUrls)
        ? new Set(
            (input.rawExtracted.imageUrls as unknown[])
              .filter((u): u is string => typeof u === "string")
              .map((u) => normalizeExternalImageUrl(u))
              .filter((u): u is string => Boolean(u)),
          )
        : null;
      const boundUrls = allowedFromScan
        ? input.approvedImageUrls.filter((u) => {
            const norm = normalizeExternalImageUrl(u);
            return Boolean(norm && allowedFromScan.has(norm));
          })
        : input.approvedImageUrls;

      if (boundUrls.length > 0) {
        const imageService = new PropertyImageService(this.db);
        await imageService.registerDiscoveredImages({
          propertyId: result.propertyId,
          sourceId: input.sourceId ?? null,
          sourceRecordId: result.sourceRecordId,
          sourceListingUrl: input.sourceUrl,
          imageUrls: boundUrls,
        });
      }
    }

    this.setCachedIdempotency(input.idempotencyKey, payloadHash, result);
    return { ...result, idempotentReplay: false };
  }

  async confirmLink(input: ConfirmLinkInput): Promise<{
    propertyId: string;
    sourceRecordId: string;
    idempotentReplay: boolean;
  }> {
    const payloadHash = this.hashPayload({
      op: "link",
      sourceUrl: input.sourceUrl,
      propertyId: input.propertyId,
      sourceId: input.sourceId ?? null,
    });
    const cached = this.getCachedIdempotency<{
      propertyId: string;
      sourceRecordId: string;
    }>(input.idempotencyKey, payloadHash);
    if (cached) {
      return { ...cached, idempotentReplay: true };
    }

    const normalizedUrl = validatePublicUrl(input.sourceUrl).toString();

    const result = await withDbTransaction(this.db, async () => {
      const tx = this.db;
      // Verify target property still exists and is active; NEVER modify its fields (OD-08-05)
      const [target] = await tx
        .select({ id: properties.id })
        .from(properties)
        .where(
          and(
            eq(properties.id, input.propertyId),
            isNull(properties.deletedAt),
          ),
        )
        .limit(1);

      if (!target) {
        throw new CollectionError(
          "PROPERTY_NOT_FOUND",
          "Bất động sản đích không còn tồn tại hoặc đã bị xóa.",
          404,
        );
      }

      const sourceId = await this.resolveOrCreateDefaultSource(
        tx,
        input.sourceId,
      );

      // Idempotent DB check: if exact (sourceId, propertyId, externalUrl) already linked, return it
      const [existingLink] = await tx
        .select({ id: sourceRecords.id })
        .from(sourceRecords)
        .where(
          and(
            eq(sourceRecords.sourceId, sourceId),
            eq(sourceRecords.propertyId, target.id),
            eq(sourceRecords.externalUrl, normalizedUrl),
          ),
        )
        .limit(1);

      if (existingLink) {
        return {
          propertyId: target.id,
          sourceRecordId: existingLink.id,
          replayed: true,
        };
      }

      const sourceRecordId = randomUUID();
      const nowIso = this.clock().toISOString();

      await tx.insert(sourceRecords).values({
        id: sourceRecordId,
        sourceId,
        propertyId: target.id,
        externalUrl: normalizedUrl,
        rawPayload: JSON.stringify(input.rawExtracted ?? { sourceUrl: normalizedUrl }),
        normalizedPayload: JSON.stringify(input.normalizedPayload ?? {}),
        status: "LINKED",
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      return { propertyId: target.id, sourceRecordId, replayed: false };
    });

    if (
      !result.replayed &&
      input.approvedImageUrls &&
      input.approvedImageUrls.length > 0
    ) {
      const allowedFromScan = Array.isArray(input.rawExtracted?.imageUrls)
        ? new Set(
            (input.rawExtracted.imageUrls as unknown[])
              .filter((u): u is string => typeof u === "string")
              .map((u) => normalizeExternalImageUrl(u))
              .filter((u): u is string => Boolean(u)),
          )
        : null;
      const boundUrls = allowedFromScan
        ? input.approvedImageUrls.filter((u) => {
            const norm = normalizeExternalImageUrl(u);
            return Boolean(norm && allowedFromScan.has(norm));
          })
        : input.approvedImageUrls;

      if (boundUrls.length > 0) {
        const imageService = new PropertyImageService(this.db);
        await imageService.registerDiscoveredImages({
          propertyId: result.propertyId,
          sourceId: input.sourceId ?? null,
          sourceRecordId: result.sourceRecordId,
          sourceListingUrl: input.sourceUrl,
          imageUrls: boundUrls,
        });
      }
    }

    const out = {
      propertyId: result.propertyId,
      sourceRecordId: result.sourceRecordId,
    };
    this.setCachedIdempotency(input.idempotencyKey, payloadHash, out);
    return { ...out, idempotentReplay: result.replayed };
  }
}

export { UrlSecurityError };

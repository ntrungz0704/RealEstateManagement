import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  customers,
  marketingDrafts,
  properties,
  propertyFeatures,
  propertyLocations,
  propertyTypeConfigs,
  propertyVerifications,
  type MarketingDraftRow,
} from "../../core/db/schema.js";
import type { SqliteConnection } from "../../core/db/sqlite.js";
import { AppError } from "../../core/errors/errorHandler.js";
import { generatePersonalizedMarketingContent } from "./marketing.personalizer.js";

export const MARKETING_PLATFORMS = [
  "FACEBOOK_GROUPS",
  "TIKTOK",
  "ZALO",
  "CHOTOT",
  "BATDONGSAN",
] as const;

export type MarketingPlatform = (typeof MARKETING_PLATFORMS)[number];

export const MARKETING_PURPOSES = [
  "SHORT_TERM_INVESTMENT",
  "OWNER_OCCUPIER",
  "LONG_TERM_INVESTMENT",
  "SERVICE_APARTMENT_DEVELOPMENT",
  "EXISTING_CUSTOMER_RETENTION",
  "OTHER",
] as const;

export type MarketingPurpose = (typeof MARKETING_PURPOSES)[number];

export const MARKETING_AUDIENCES = [
  "OWNER_OCCUPIER_BUYER",
  "YOUNG_FAMILY",
  "MULTI_GEN_FAMILY",
  "SHORT_TERM_INVESTOR",
  "LONG_TERM_INVESTOR",
  "RENTAL_INVESTOR",
  "CHDV_DEVELOPER",
  "EXISTING_CUSTOMER",
  "SIMILAR_SEEKER",
  "CUSTOM",
] as const;

export type MarketingAudience = (typeof MARKETING_AUDIENCES)[number];

export const MARKETING_PURPOSE_LABELS: Record<MarketingPurpose, string> = {
  SHORT_TERM_INVESTMENT: "Đầu tư ngắn hạn",
  OWNER_OCCUPIER: "Mua ở thực — An cư",
  LONG_TERM_INVESTMENT: "Đầu tư trung & dài hạn",
  SERVICE_APARTMENT_DEVELOPMENT: "Đầu tư xây căn hộ dịch vụ (CHDV)",
  EXISTING_CUSTOMER_RETENTION: "Chăm sóc khách hàng cũ",
  OTHER: "Khác / Chưa xác định",
};

export const MARKETING_AUDIENCE_LABELS: Record<MarketingAudience, string> = {
  OWNER_OCCUPIER_BUYER: "Người mua ở thực",
  YOUNG_FAMILY: "Gia đình trẻ",
  MULTI_GEN_FAMILY: "Gia đình nhiều thế hệ",
  SHORT_TERM_INVESTOR: "Nhà đầu tư ngắn hạn",
  LONG_TERM_INVESTOR: "Nhà đầu tư dài hạn",
  RENTAL_INVESTOR: "Nhà đầu tư khai thác cho thuê",
  CHDV_DEVELOPER: "Nhà đầu tư xây CHDV",
  EXISTING_CUSTOMER: "Khách hàng cũ",
  SIMILAR_SEEKER: "Khách hàng đang tìm sản phẩm tương tự",
  CUSTOM: "Tùy chỉnh",
};

export interface CustomerPersonalizationContext {
  id: string;
  fullName: string;
  preferredLocation: string | null;
  budgetMaxVnd: number | null;
  preferredAreaMinSqm: number | null;
}

export const MARKETING_DRAFT_STATUSES = ["DRAFT", "READY", "ARCHIVED"] as const;
export type MarketingDraftStatus = (typeof MARKETING_DRAFT_STATUSES)[number];

export interface CanonicalPropertySnapshot {
  id: string;
  code: string;
  title: string;
  transactionType: string;
  propertyTypeCode: string;
  propertyTypeLabel: string;
  priceVnd: number | null;
  areaSqm: number | null;
  unitPricePerSqm: number | null;
  availabilityStatus: string;
  verificationStatus: string;
  legalVerificationStatus: string | null;
  province: string | null;
  district: string | null;
  ward: string | null;
  street: string | null;
  fullAddress: string | null;
  frontageM: string | null;
  floors: string | null;
  bedrooms: string | null;
  bathrooms: string | null;
  legalInfo: string | null;
  notes: string;
}

export interface GeneratedMarketingContent {
  platform: MarketingPlatform;
  marketingPurpose: MarketingPurpose;
  targetAudience: MarketingAudience;
  generatorMode: "DETERMINISTIC_TEMPLATE";
  headline: string;
  body: string;
  caption: string;
  hashtags: string;
  cta: string;
  missingFields: string[];
  unverifiedWarnings: string[];
  quality: MarketingQualityReport;
}

export interface MarketingQualityWarning {
  code: string;
  severity: "WARNING" | "INFO";
  message: string;
}

export interface MarketingQualityReport {
  checklistLabel: string;
  passedChecks: number;
  totalChecks: number;
  checklistScore: number;
  warnings: MarketingQualityWarning[];
}

export interface ContentGeneratorProvider {
  readonly mode: "DETERMINISTIC_TEMPLATE";
  generate(
    prop: CanonicalPropertySnapshot,
    platform: MarketingPlatform,
    options?: {
      tiktokDurationSec?: 15 | 30 | 60;
      marketingPurpose?: MarketingPurpose;
      targetAudience?: MarketingAudience;
      customerContext?: CustomerPersonalizationContext | null;
      customInstructions?: string;
    },
  ): Omit<GeneratedMarketingContent, "quality">;
}

function formatPriceVn(priceVnd: number | null): string | null {
  if (priceVnd === null || !Number.isFinite(priceVnd)) return null;
  if (priceVnd >= 1_000_000_000) {
    return `${Number((priceVnd / 1_000_000_000).toFixed(2))} tỷ`;
  }
  if (priceVnd >= 1_000_000) {
    return `${Number((priceVnd / 1_000_000).toFixed(1))} triệu`;
  }
  return `${priceVnd.toLocaleString("vi-VN")} đ`;
}

function formatLocationShort(prop: CanonicalPropertySnapshot): string | null {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of [prop.ward, prop.district, prop.province]) {
    if (!raw) continue;
    for (const seg of raw.split(",")) {
      const cleaned = seg.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        parts.push(cleaned);
      }
    }
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

const UNSUPPORTED_CLAIM_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /giá rẻ nhất khu vực/i, label: "giá rẻ nhất khu vực" },
  { pattern: /cam kết sinh lời/i, label: "cam kết sinh lời" },
  { pattern: /pháp lý hoàn hảo/i, label: "pháp lý hoàn hảo" },
  { pattern: /đảm bảo tăng giá/i, label: "đảm bảo tăng giá" },
  { pattern: /chắc chắn lời/i, label: "chắc chắn lời" },
];

export function evaluateMarketingContentQuality(
  prop: CanonicalPropertySnapshot,
  draft: {
    platform: MarketingPlatform;
    marketingPurpose?: MarketingPurpose;
    headline: string;
    body: string;
    caption?: string | null;
    hashtags?: string | null;
    cta?: string | null;
  },
): MarketingQualityReport {
  const warnings: MarketingQualityWarning[] = [];
  const fullText = [draft.headline, draft.body, draft.caption ?? "", draft.cta ?? ""]
    .join("\n")
    .trim();
  const lowerFull = fullText.toLowerCase();

  let passed = 0;
  const total = 8;

  // 1. Headline clarity
  if (draft.headline.trim().length >= 15) {
    passed++;
  } else {
    warnings.push({
      code: "HEADLINE_TOO_SHORT",
      severity: "WARNING",
      message: "Tiêu đề còn quá ngắn, nên nêu rõ loại hình và khu vực.",
    });
  }

  // 2. Location in headline/body
  const locTokens = [prop.ward, prop.district, prop.province]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.toLowerCase());
  const hasLocInHeadline =
    locTokens.length === 0 ||
    locTokens.some((tok) => draft.headline.toLowerCase().includes(tok));
  if (hasLocInHeadline && locTokens.length > 0) {
    passed++;
  } else {
    warnings.push({
      code: "MISSING_LOCATION_IN_HEADLINE",
      severity: "WARNING",
      message: "Tiêu đề chưa nêu khu vực.",
    });
  }

  // 3. Price available
  if (prop.priceVnd !== null) {
    passed++;
  } else {
    warnings.push({
      code: "MISSING_PRICE",
      severity: "WARNING",
      message: "Thiếu giá bán.",
    });
  }

  // 4. Area available
  if (prop.areaSqm !== null) {
    passed++;
  } else {
    warnings.push({
      code: "MISSING_AREA",
      severity: "WARNING",
      message: "Chưa có diện tích.",
    });
  }

  // 5. Legal verification
  const isLegalVerified =
    prop.legalVerificationStatus === "VERIFIED" ||
    prop.verificationStatus === "VERIFIED";
  if (isLegalVerified) {
    passed++;
  } else {
    warnings.push({
      code: "UNVERIFIED_LEGAL",
      severity: "WARNING",
      message: "Thông tin pháp lý chưa xác minh.",
    });
  }

  if (
    draft.marketingPurpose === "SERVICE_APARTMENT_DEVELOPMENT" &&
    !isLegalVerified
  ) {
    warnings.push({
      code: "CHDV_UNVERIFIED_PLANNING",
      severity: "WARNING",
      message:
        "Bài CHDV chưa có thông tin quy hoạch và pháp lý xây dựng được xác minh.",
    });
  }

  // 6. CTA presence
  const hasCta =
    (draft.cta && draft.cta.trim().length >= 5) ||
    /liên hệ|nhắn tin|inbox|gọi|xem nhà|trao đổi/i.test(lowerFull);
  if (hasCta) {
    passed++;
  } else {
    warnings.push({
      code: "MISSING_CTA",
      severity: "WARNING",
      message: "Thiếu lời kêu gọi hành động (CTA).",
    });
  }

  // 7. Unsupported / exaggerated claims check
  const matchedClaims = UNSUPPORTED_CLAIM_PATTERNS.filter((p) =>
    p.pattern.test(fullText),
  ).map((p) => p.label);
  if (matchedClaims.length === 0) {
    passed++;
  } else {
    warnings.push({
      code: "UNSUPPORTED_CLAIMS",
      severity: "WARNING",
      message: `Có cụm từ cam kết/thổi phồng chưa được kiểm chứng: ${matchedClaims.join(", ")}.`,
    });
  }

  // 8. Keyword stuffing check (any 4+ char word repeated > 8 times)
  const words = lowerFull
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const counts = new Map<string, number>();
  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const stuffed = Array.from(counts.entries()).find(([, c]) => c > 8);
  if (!stuffed) {
    passed++;
  } else {
    warnings.push({
      code: "KEYWORD_STUFFING",
      severity: "WARNING",
      message: `Nội dung lặp từ khóa quá nhiều ("${stuffed[0]}" xuất hiện ${stuffed[1]} lần).`,
    });
  }

  return {
    checklistLabel:
      "Đánh giá mức độ đầy đủ nội dung (Checklist chất lượng — không phải cam kết thứ hạng SEO hay hiệu quả quảng cáo)",
    passedChecks: passed,
    totalChecks: total,
    checklistScore: Math.round((passed / total) * 100),
    warnings,
  };
}

export class DeterministicTemplateContentGenerator
  implements ContentGeneratorProvider
{
  readonly mode = "DETERMINISTIC_TEMPLATE" as const;

  generate(
    prop: CanonicalPropertySnapshot,
    platform: MarketingPlatform,
    options?: {
      tiktokDurationSec?: 15 | 30 | 60;
      marketingPurpose?: MarketingPurpose;
      targetAudience?: MarketingAudience;
      customerContext?: CustomerPersonalizationContext | null;
      customInstructions?: string;
    },
  ): Omit<GeneratedMarketingContent, "quality"> {
    return generatePersonalizedMarketingContent(prop, platform, options);
  }
}

export class MarketingService {
  private readonly generator: ContentGeneratorProvider;

  constructor(
    private readonly dbConn: SqliteConnection,
    generator?: ContentGeneratorProvider,
  ) {
    this.generator = generator ?? new DeterministicTemplateContentGenerator();
  }

  private async loadPropertySnapshot(
    propertyId: string,
  ): Promise<CanonicalPropertySnapshot> {
    const [prop] = await this.dbConn.db
      .select()
      .from(properties)
      .where(and(eq(properties.id, propertyId), isNull(properties.deletedAt)))
      .limit(1);

    if (!prop) {
      throw new AppError(
        404,
        "PROPERTY_NOT_FOUND",
        "Không tìm thấy bất động sản để soạn nội dung đăng tin.",
      );
    }

    const [[loc], [typeCfg], features, verRows] = await Promise.all([
      this.dbConn.db
        .select()
        .from(propertyLocations)
        .where(eq(propertyLocations.propertyId, propertyId))
        .limit(1),
      this.dbConn.db
        .select()
        .from(propertyTypeConfigs)
        .where(eq(propertyTypeConfigs.code, prop.propertyTypeCode))
        .limit(1),
      this.dbConn.db
        .select()
        .from(propertyFeatures)
        .where(eq(propertyFeatures.propertyId, propertyId)),
      this.dbConn.db
        .select()
        .from(propertyVerifications)
        .where(
          and(
            eq(propertyVerifications.propertyId, propertyId),
            eq(propertyVerifications.verificationGroup, "LEGAL"),
          ),
        )
        .limit(1),
    ]);

    const getFeat = (key: string): string | null => {
      const f = features.find((x) => x.fieldKey === key);
      const v = f?.fieldValue?.trim();
      return v && v.length > 0 ? v : null;
    };

    const unitPricePerSqm =
      prop.priceVnd !== null && prop.areaSqm !== null && prop.areaSqm > 0
        ? Math.round(prop.priceVnd / prop.areaSqm)
        : null;

    return {
      id: prop.id,
      code: prop.code,
      title: prop.title,
      transactionType: prop.transactionType,
      propertyTypeCode: prop.propertyTypeCode,
      propertyTypeLabel: typeCfg?.displayName ?? prop.propertyTypeCode,
      priceVnd: prop.priceVnd,
      areaSqm: prop.areaSqm,
      unitPricePerSqm,
      availabilityStatus: prop.availabilityStatus,
      verificationStatus: prop.verificationStatus,
      legalVerificationStatus: verRows[0]?.status ?? null,
      province: loc?.province ?? null,
      district: loc?.district ?? null,
      ward: loc?.ward ?? null,
      street: loc?.street ?? null,
      fullAddress: loc?.fullAddress ?? null,
      frontageM: getFeat("frontage_m"),
      floors: getFeat("floors"),
      bedrooms: getFeat("bedrooms"),
      bathrooms: getFeat("bathrooms"),
      legalInfo: getFeat("legal_status"),
      notes: prop.notes,
    };
  }

  async generateForProperty(
    propertyId: string,
    platform: MarketingPlatform,
    options?: {
      tiktokDurationSec?: 15 | 30 | 60;
      marketingPurpose?: MarketingPurpose;
      targetAudience?: MarketingAudience;
      customerId?: string;
      customInstructions?: string;
    },
  ): Promise<{
    property: CanonicalPropertySnapshot;
    generated: GeneratedMarketingContent;
  }> {
    const snapshot = await this.loadPropertySnapshot(propertyId);
    let customerContext: CustomerPersonalizationContext | null = null;
    if (options?.customerId && platform === "ZALO") {
      const [cust] = await this.dbConn.db
        .select({
          id: customers.id,
          fullName: customers.fullName,
          preferredLocation: customers.preferredLocation,
          budgetMaxVnd: customers.budgetMaxVnd,
          preferredAreaMinSqm: customers.preferredAreaMinSqm,
        })
        .from(customers)
        .where(
          and(
            eq(customers.id, options.customerId),
            isNull(customers.deletedAt),
          ),
        )
        .limit(1);
      if (cust) {
        customerContext = cust;
      }
    }
    const base = this.generator.generate(snapshot, platform, {
      tiktokDurationSec: options?.tiktokDurationSec,
      marketingPurpose: options?.marketingPurpose,
      targetAudience: options?.targetAudience,
      customerContext,
      customInstructions: options?.customInstructions,
    });
    const quality = evaluateMarketingContentQuality(snapshot, {
      platform,
      marketingPurpose: base.marketingPurpose,
      headline: base.headline,
      body: base.body,
      caption: base.caption,
      hashtags: base.hashtags,
      cta: base.cta,
    });
    return {
      property: snapshot,
      generated: {
        ...base,
        quality,
      },
    };
  }

  async listDraftsByProperty(
    propertyId: string,
    platform?: MarketingPlatform,
  ): Promise<MarketingDraftRow[]> {
    const whereClause = platform
      ? and(
          eq(marketingDrafts.propertyId, propertyId),
          eq(marketingDrafts.platform, platform),
        )
      : eq(marketingDrafts.propertyId, propertyId);

    return this.dbConn.db
      .select()
      .from(marketingDrafts)
      .where(whereClause)
      .orderBy(desc(marketingDrafts.updatedAt));
  }

  async getDraftsSummary(
    propertyIds?: string[],
  ): Promise<Record<string, { count: number; platforms: MarketingPlatform[] }>> {
    const rows =
      propertyIds && propertyIds.length > 0
        ? await this.dbConn.db
            .select({
              propertyId: marketingDrafts.propertyId,
              platform: marketingDrafts.platform,
            })
            .from(marketingDrafts)
            .where(inArray(marketingDrafts.propertyId, propertyIds))
        : await this.dbConn.db
            .select({
              propertyId: marketingDrafts.propertyId,
              platform: marketingDrafts.platform,
            })
            .from(marketingDrafts);

    const summary: Record<
      string,
      { count: number; platforms: MarketingPlatform[] }
    > = {};
    for (const r of rows) {
      let entry = summary[r.propertyId];
      if (!entry) {
        entry = { count: 0, platforms: [] };
        summary[r.propertyId] = entry;
      }
      entry.count += 1;
      const p = r.platform as MarketingPlatform;
      if (!entry.platforms.includes(p)) {
        entry.platforms.push(p);
      }
    }
    return summary;
  }

  async createDraft(
    propertyId: string,
    input: {
      platform: MarketingPlatform;
      marketingPurpose?: MarketingPurpose;
      targetAudience?: MarketingAudience;
      customerId?: string | null;
      headline: string;
      body: string;
      caption?: string | null;
      hashtags?: string | null;
      cta?: string | null;
      originalGeneratedJson?: string | null;
      status?: MarketingDraftStatus;
    },
  ): Promise<{ draft: MarketingDraftRow; quality: MarketingQualityReport }> {
    const snapshot = await this.loadPropertySnapshot(propertyId);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const purpose = input.marketingPurpose ?? "OWNER_OCCUPIER";
    const row: MarketingDraftRow = {
      id,
      propertyId,
      platform: input.platform,
      marketingPurpose: purpose,
      targetAudience: input.targetAudience ?? "OWNER_OCCUPIER_BUYER",
      customerId: input.customerId ?? null,
      headline: input.headline.trim(),
      body: input.body,
      caption: input.caption ?? null,
      hashtags: input.hashtags ?? null,
      cta: input.cta ?? null,
      originalGeneratedJson: input.originalGeneratedJson ?? null,
      status: input.status ?? "DRAFT",
      createdAt: now,
      updatedAt: now,
    };

    await this.dbConn.db.insert(marketingDrafts).values(row);

    const quality = evaluateMarketingContentQuality(snapshot, {
      platform: input.platform,
      marketingPurpose: purpose,
      headline: row.headline,
      body: row.body,
      caption: row.caption,
      hashtags: row.hashtags,
      cta: row.cta,
    });

    return { draft: row, quality };
  }

  async updateDraft(
    draftId: string,
    input: {
      headline?: string;
      body?: string;
      caption?: string | null;
      hashtags?: string | null;
      cta?: string | null;
      status?: MarketingDraftStatus;
    },
  ): Promise<{ draft: MarketingDraftRow; quality: MarketingQualityReport }> {
    const [existing] = await this.dbConn.db
      .select()
      .from(marketingDrafts)
      .where(eq(marketingDrafts.id, draftId))
      .limit(1);

    if (!existing) {
      throw new AppError(
        404,
        "DRAFT_NOT_FOUND",
        "Không tìm thấy bản nháp nội dung đăng tin.",
      );
    }

    const now = new Date().toISOString();
    const updated: MarketingDraftRow = {
      ...existing,
      headline:
        input.headline !== undefined ? input.headline.trim() : existing.headline,
      body: input.body !== undefined ? input.body : existing.body,
      caption: input.caption !== undefined ? input.caption : existing.caption,
      hashtags:
        input.hashtags !== undefined ? input.hashtags : existing.hashtags,
      cta: input.cta !== undefined ? input.cta : existing.cta,
      status: input.status !== undefined ? input.status : existing.status,
      updatedAt: now,
    };

    await this.dbConn.db
      .update(marketingDrafts)
      .set({
        headline: updated.headline,
        body: updated.body,
        caption: updated.caption,
        hashtags: updated.hashtags,
        cta: updated.cta,
        status: updated.status,
        updatedAt: updated.updatedAt,
      })
      .where(eq(marketingDrafts.id, draftId));

    const snapshot = await this.loadPropertySnapshot(existing.propertyId);
    const quality = evaluateMarketingContentQuality(snapshot, {
      platform: updated.platform as MarketingPlatform,
      headline: updated.headline,
      body: updated.body,
      caption: updated.caption,
      hashtags: updated.hashtags,
      cta: updated.cta,
    });

    return { draft: updated, quality };
  }

  async deleteDraft(draftId: string): Promise<void> {
    const [existing] = await this.dbConn.db
      .select({ id: marketingDrafts.id })
      .from(marketingDrafts)
      .where(eq(marketingDrafts.id, draftId))
      .limit(1);

    if (!existing) {
      throw new AppError(
        404,
        "DRAFT_NOT_FOUND",
        "Không tìm thấy bản nháp nội dung đăng tin.",
      );
    }

    await this.dbConn.db
      .delete(marketingDrafts)
      .where(eq(marketingDrafts.id, draftId));
  }
}

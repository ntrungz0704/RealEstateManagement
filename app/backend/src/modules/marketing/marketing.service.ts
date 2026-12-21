import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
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

export const MARKETING_PLATFORMS = [
  "FACEBOOK_GROUPS",
  "TIKTOK",
  "ZALO",
  "CHOTOT",
  "BATDONGSAN",
] as const;

export type MarketingPlatform = (typeof MARKETING_PLATFORMS)[number];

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
    options?: { tiktokDurationSec?: 15 | 30 | 60 },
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
    options?: { tiktokDurationSec?: 15 | 30 | 60 },
  ): Omit<GeneratedMarketingContent, "quality"> {
    const txLabel = prop.transactionType === "RENT" ? "Cho thuê" : "Bán";
    const typeLabel = prop.propertyTypeLabel || "Bất động sản";
    const locShort = formatLocationShort(prop);
    const priceText = formatPriceVn(prop.priceVnd);
    const areaText = prop.areaSqm !== null ? `${prop.areaSqm} m²` : null;
    const unitPriceText =
      prop.unitPricePerSqm !== null
        ? `${Number((prop.unitPricePerSqm / 1_000_000).toFixed(1))} triệu/m²`
        : null;

    const missingFields: string[] = [];
    const unverifiedWarnings: string[] = [];

    if (prop.priceVnd === null) missingFields.push("Giá chào (VND)");
    if (prop.areaSqm === null) missingFields.push("Diện tích (m²)");
    if (!locShort) missingFields.push("Khu vực / Địa chỉ (Phường, Tỉnh/TP)");
    if (!prop.frontageM) missingFields.push("Mặt tiền (m)");
    if (!prop.floors) missingFields.push("Số tầng / Kết cấu");
    if (!prop.legalInfo) missingFields.push("Chi tiết pháp lý");

    const isLegalVerified =
      prop.legalVerificationStatus === "VERIFIED" ||
      prop.verificationStatus === "VERIFIED";
    if (!isLegalVerified) {
      unverifiedWarnings.push(
        "Thông tin pháp lý chưa được xác minh — bản nháp không tự ghi 'sổ hồng riêng' hay cam kết pháp lý.",
      );
    }

    const structureParts = [
      areaText ? `Diện tích: ${areaText}` : null,
      prop.frontageM ? `Mặt tiền: ${prop.frontageM}m` : null,
      prop.floors ? `Kết cấu: ${prop.floors} tầng` : null,
      prop.bedrooms ? `Phòng ngủ: ${prop.bedrooms}` : null,
      prop.bathrooms ? `Phòng tắm: ${prop.bathrooms}` : null,
    ].filter((v): v is string => Boolean(v));

    const legalLine = isLegalVerified
      ? `Pháp lý: ${prop.legalInfo || "Đã xác minh hồ sơ"}.`
      : "Pháp lý: Đang cập nhật / cần xác minh trực tiếp khi xem thực tế.";

    const locTag = prop.ward
      ? `#${prop.ward.replace(/\s+/g, "")}`
      : prop.province
        ? `#${prop.province.replace(/\s+/g, "")}`
        : "#BatDongSan";
    const baseHashtags = `${locTag} #${typeLabel.replace(/\s+/g, "")} #NhaDat`;

    const ctaDefault = `Liên hệ trực tiếp để nhận thêm thông tin thực tế và hẹn lịch xem (Mã tham chiếu: ${prop.code}).`;

    if (platform === "FACEBOOK_GROUPS") {
      const headline = `${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` — ${priceText}` : ""}`;
      const body = [
        `Thông tin thực tế ${typeLabel.toLowerCase()} đang chào ${txLabel.toLowerCase()}:`,
        "",
        locShort ? `- Khu vực: ${locShort}` : "- Khu vực: [Cần bổ sung khu vực]",
        priceText
          ? `- Giá chào: ${priceText}${unitPriceText ? ` (~${unitPriceText})` : ""}`
          : "- Giá chào: [Cần bổ sung giá]",
        structureParts.length > 0
          ? `- Thông số hiện có: ${structureParts.join(" | ")}`
          : "- Thông số: [Cần bổ sung diện tích / kết cấu]",
        `- ${legalLine}`,
        prop.notes ? `- Ghi chú thực tế: ${prop.notes}` : null,
        "",
        "Lưu ý: Anh/chị quan tâm vui lòng nhắn tin để trao đổi thông tin chi tiết và sắp xếp lịch xem phù hợp.",
      ]
        .filter((v): v is string => v !== null)
        .join("\n");

      return {
        platform,
        generatorMode: this.mode,
        headline,
        body,
        caption: headline,
        hashtags: baseHashtags,
        cta: ctaDefault,
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "TIKTOK") {
      const dur = options?.tiktokDurationSec ?? 30;
      const headline = `Review nhanh ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`;
      const body = [
        `[GÓI KỊCH BẢN VIDEO TIKTOK — THỜI LƯỢNG ĐỀ XUẤT: ${dur} GIÂY]`,
        "",
        `1. Hook 3 giây đầu (On-screen text + Voice-over):`,
        `   - Text màn hình: "${txLabel} ${typeLabel}${locShort ? ` - ${locShort}` : ""}${priceText ? ` | ${priceText}` : ""}"`,
        `   - Lời thoại: "Cùng xem nhanh thực tế căn ${typeLabel.toLowerCase()}${locShort ? ` tại ${locShort}` : ""} với thông tin minh bạch."`,
        "",
        `2. Cảnh quay thực tế (chỉ quay đúng hiện trạng đã xác nhận):`,
        `   - Cảnh 1 (0–8s): Mặt ngoài và lối vào thực tế.${prop.frontageM ? ` Nêu rõ mặt tiền ${prop.frontageM}m.` : ""}`,
        `   - Cảnh 2 (8–${dur === 15 ? 12 : 20}s): Không gian bên trong theo hiện trạng.${structureParts.length > 0 ? ` Thông số: ${structureParts.join(", ")}.` : " [Bổ sung thông số thực tế trước khi quay]."}`,
        `   - Cảnh 3 (${dur === 15 ? "12–15s" : `20–${dur}s`}): Tóm tắt giá chào (${priceText ?? "Chưa cập nhật"}) và ${legalLine}`,
        "",
        `3. Lưu ý sản xuất:`,
        `   - Không quay hoặc mô tả các hạng mục chưa được xác minh trong hồ sơ.`,
      ].join("\n");

      const caption = `${headline}. ${structureParts.slice(0, 2).join(" • ")}. ${ctaDefault}`;
      return {
        platform,
        generatorMode: this.mode,
        headline,
        body,
        caption,
        hashtags: `${baseHashtags} #ReviewNhaDat #TikTokRealEstate`,
        cta: "Nhắn tin trực tiếp để nhận thông tin đầy đủ và đặt lịch xem nhà thực tế.",
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "ZALO") {
      const headline = `${txLabel} ${typeLabel}${locShort ? ` — ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`;
      const body = [
        `Gửi anh/chị thông tin ${typeLabel.toLowerCase()} (Mã ${prop.code}):`,
        locShort ? `• Vị trí: ${locShort}` : "• Vị trí: [Cần bổ sung]",
        priceText ? `• Giá chào: ${priceText}` : "• Giá chào: [Cần bổ sung]",
        areaText ? `• Diện tích: ${areaText}` : "• Diện tích: [Cần bổ sung]",
        structureParts.length > 1
          ? `• Chi tiết: ${structureParts.slice(1).join(", ")}`
          : null,
        `• ${legalLine}`,
        "",
        "(Phù hợp gửi tin nhắn Zalo trực tiếp hoặc đăng bài Zalo OA sau khi rà soát.)",
      ]
        .filter((v): v is string => v !== null)
        .join("\n");

      return {
        platform,
        generatorMode: this.mode,
        headline,
        body,
        caption: headline,
        hashtags: "",
        cta: `Anh/chị cần xem thực tế hoặc thêm hình ảnh, nhắn lại giúp em theo mã ${prop.code} nhé.`,
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "CHOTOT") {
      const headline = `${txLabel} ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` giá ${priceText}` : ""}`;
      const body = [
        `Loại hình: ${typeLabel} (${txLabel})`,
        `Khu vực: ${locShort ?? "[Cần bổ sung khu vực]"}`,
        `Giá chào: ${priceText ?? "[Cần bổ sung giá]"}`,
        `Diện tích: ${areaText ?? "[Cần bổ sung diện tích]"}`,
        structureParts.length > 1
          ? `Thông số khác: ${structureParts.slice(1).join(", ")}`
          : null,
        legalLine,
        prop.notes ? `Mô tả thêm: ${prop.notes}` : null,
        "",
        "Thông tin được tổng hợp từ hồ sơ hiện có. Vui lòng kiểm tra đúng danh mục tin đăng trên Chợ Tốt trước khi đăng thủ công.",
      ]
        .filter((v): v is string => v !== null)
        .join("\n");

      return {
        platform,
        generatorMode: this.mode,
        headline,
        body,
        caption: "",
        hashtags: "",
        cta: ctaDefault,
        missingFields,
        unverifiedWarnings,
      };
    }

    // BATDONGSAN
    const headline = `${txLabel} ${typeLabel}${locShort ? ` ${locShort}` : ""}${areaText ? `, diện tích ${areaText}` : ""}${priceText ? `, giá ${priceText}` : ""}`;
    const body = [
      `Thông tin chi tiết ${typeLabel.toLowerCase()} cần ${txLabel.toLowerCase()}:`,
      "",
      `1. Vị trí: ${prop.fullAddress || locShort || "[Cần bổ sung địa chỉ/khu vực]"}.`,
      `2. Giá và diện tích: Giá chào ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (~${unitPriceText})` : ""}; diện tích ${areaText ?? "[Cần bổ sung]"}.`,
      `3. Kết cấu & thông số: ${structureParts.length > 0 ? structureParts.join("; ") : "[Cần bổ sung thông số thực tế]"}.`,
      `4. ${legalLine}`,
      prop.notes ? `5. Ghi chú bổ sung: ${prop.notes}` : null,
      "",
      "Quý khách có nhu cầu tìm hiểu thêm thông tin hồ sơ hoặc đặt lịch xem thực tế vui lòng liên hệ trực tiếp.",
    ]
      .filter((v): v is string => v !== null)
      .join("\n");

    return {
      platform,
      generatorMode: this.mode,
      headline,
      body,
      caption: "",
      hashtags: "",
      cta: ctaDefault,
      missingFields,
      unverifiedWarnings,
    };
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
    options?: { tiktokDurationSec?: 15 | 30 | 60 },
  ): Promise<{
    property: CanonicalPropertySnapshot;
    generated: GeneratedMarketingContent;
  }> {
    const snapshot = await this.loadPropertySnapshot(propertyId);
    const base = this.generator.generate(snapshot, platform, options);
    const quality = evaluateMarketingContentQuality(snapshot, {
      platform,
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
    const row: MarketingDraftRow = {
      id,
      propertyId,
      platform: input.platform,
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

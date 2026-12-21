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
    },
  ): Omit<GeneratedMarketingContent, "quality"> {
    const purpose: MarketingPurpose =
      options?.marketingPurpose ?? "OWNER_OCCUPIER";
    const audience: MarketingAudience =
      options?.targetAudience ?? "OWNER_OCCUPIER_BUYER";
    const isPrivateChannel = platform === "ZALO";
    const custCtx = isPrivateChannel ? (options?.customerContext ?? null) : null;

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
    if (purpose === "SERVICE_APARTMENT_DEVELOPMENT") {
      unverifiedWarnings.push(
        "Nội dung CHDV chỉ phản ánh hiện trạng và ý tưởng tham khảo; bắt buộc kiểm tra quy hoạch & giấy phép xây dựng trước khi cam kết.",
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

    const purposeConfig: Record<
      MarketingPurpose,
      { angle: string; sectionBlock: string; cta: string; tag: string }
    > = {
      OWNER_OCCUPIER: {
        angle: `Gợi ý an cư thực tế cho ${MARKETING_AUDIENCE_LABELS[audience].toLowerCase()}`,
        sectionBlock: `Điểm phù hợp nhu cầu ở thực: Không gian sử dụng rõ ràng (${structureParts.join(", ") || "đang cập nhật công năng"}), thuận tiện sinh hoạt hằng ngày tại khu vực ${locShort ?? "hiện hữu"}.`,
        cta: `Liên hệ xem nhà thực tế để trực tiếp cảm nhận không gian sống (Mã: ${prop.code}).`,
        tag: "#MuaOThuc #AnCu",
      },
      SHORT_TERM_INVESTMENT: {
        angle: `Cơ hội cân nhắc cho ${MARKETING_AUDIENCE_LABELS[audience].toLowerCase()}`,
        sectionBlock: `Thông số cân nhắc đầu tư ngắn hạn: Giá chào ${priceText ?? "đang cập nhật"}${unitPriceText ? ` (~${unitPriceText})` : ""}, vị trí ${locShort ?? "đang cập nhật"}. Nhà đầu tư nên đối chiếu thêm giao dịch thực tế cùng khu vực trước khi quyết định (không cam kết lợi nhuận hay thanh khoản).`,
        cta: `Nhắn tin nhận đầy đủ hồ sơ hiện trạng để thẩm định bài toán đầu tư (Mã: ${prop.code}).`,
        tag: "#DauTuNganHan",
      },
      LONG_TERM_INVESTMENT: {
        angle: `Tài sản tích lũy trung & dài hạn cho ${MARKETING_AUDIENCE_LABELS[audience].toLowerCase()}`,
        sectionBlock: `Đặc điểm khai thác & nắm giữ dài hạn: Vị trí ${locShort ?? "đang cập nhật"}, hiện trạng ${structureParts.join(", ") || "đang cập nhật"}. Phù hợp nhà đầu tư ưu tiên giá trị sử dụng thực và nắm giữ dài hạn (không suy diễn quy hoạch hay tỷ suất sinh lời chưa kiểm chứng).`,
        cta: `Liên hệ trao đổi chi tiết hồ sơ và hẹn khảo sát thực tế khu vực (Mã: ${prop.code}).`,
        tag: "#DauTuDaiHan #TichLuyTaiSan",
      },
      SERVICE_APARTMENT_DEVELOPMENT: {
        angle: `Khảo sát tiềm năng phát triển CHDV cho ${MARKETING_AUDIENCE_LABELS[audience].toLowerCase()}`,
        sectionBlock: [
          `[Thông tin hiện trạng]: ${structureParts.join(" | ") || "Chưa đủ thông số diện tích/kết cấu"}.`,
          `[Ý tưởng khai thác tham khảo]: Có thể nghiên cứu phương án cải tạo hoặc khai thác lưu trú tùy theo hiện trạng thực tế.`,
          `[Thông tin cần xác minh]: Bắt buộc kiểm tra quy hoạch, mật độ xây dựng, số tầng được phép và giấy phép PCCC/xây dựng tại cơ quan chức năng trước khi đầu tư CHDV.`,
        ].join("\n"),
        cta: `Liên hệ nhận thông tin hiện trạng & hẹn khảo sát thực địa để kiểm tra điều kiện quy hoạch (Mã: ${prop.code}).`,
        tag: "#DauTuCHDV #CanHoDichVu",
      },
      EXISTING_CUSTOMER_RETENTION: {
        angle: custCtx
          ? `Gửi riêng anh/chị ${custCtx.fullName} — sản phẩm mới phù hợp nhu cầu đã trao đổi`
          : `Cập nhật nguồn hàng mới phù hợp dành cho khách hàng đang theo dõi`,
        sectionBlock: custCtx
          ? `Lý do gửi anh/chị tham khảo: Dựa trên nhu cầu đã ghi nhận${custCtx.preferredLocation ? ` (khu vực ${custCtx.preferredLocation})` : ""}${custCtx.budgetMaxVnd ? ` (ngân sách ≤ ${formatPriceVn(custCtx.budgetMaxVnd)})` : ""}, căn ${prop.code} tại ${locShort ?? "khu vực quan tâm"} có mức giá ${priceText ?? "thương lượng"} khá sát tiêu chí.`
          : `Cập nhật nhanh một căn mới trong kho hàng có thông số rõ ràng để anh/chị tham khảo thêm lựa chọn phù hợp.`,
        cta: `Anh/chị xem qua thông tin, nếu thấy hợp ý nhắn lại để em sắp xếp lịch xem thực tế nhé (Mã: ${prop.code}).`,
        tag: "#CapNhatNguonHang",
      },
      OTHER: {
        angle: `Thông tin thực tế ${typeLabel.toLowerCase()} đang chào ${txLabel.toLowerCase()}`,
        sectionBlock: `Thông số hiện trạng: ${structureParts.join(" | ") || "Đang cập nhật"}.`,
        cta: `Liên hệ trực tiếp để nhận thêm thông tin thực tế và hẹn lịch xem (Mã tham chiếu: ${prop.code}).`,
        tag: "",
      },
    };

    const pCfg = purposeConfig[purpose];

    if (platform === "FACEBOOK_GROUPS") {
      const headline = `${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` — ${priceText}` : ""} (${MARKETING_PURPOSE_LABELS[purpose]})`;
      const body = [
        `${pCfg.angle}:`,
        "",
        locShort ? `- Khu vực: ${locShort}` : "- Khu vực: [Cần bổ sung khu vực]",
        priceText
          ? `- Giá chào: ${priceText}${unitPriceText ? ` (~${unitPriceText})` : ""}`
          : "- Giá chào: [Cần bổ sung giá]",
        structureParts.length > 0
          ? `- Thông số hiện có: ${structureParts.join(" | ")}`
          : "- Thông số: [Cần bổ sung diện tích / kết cấu]",
        `- ${legalLine}`,
        "",
        pCfg.sectionBlock,
        prop.notes ? `\nGhi chú thực tế: ${prop.notes}` : null,
      ]
        .filter((v): v is string => v !== null)
        .join("\n");

      return {
        platform,
        marketingPurpose: purpose,
        targetAudience: audience,
        generatorMode: this.mode,
        headline,
        body,
        caption: headline,
        hashtags: `${baseHashtags} ${pCfg.tag}`.trim(),
        cta: pCfg.cta,
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "TIKTOK") {
      const dur = options?.tiktokDurationSec ?? 30;
      const headline = `Review ${MARKETING_PURPOSE_LABELS[purpose]}: ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`;
      const body = [
        `[KỊCH BẢN VIDEO TIKTOK — ${dur} GIÂY | MỤC ĐÍCH: ${MARKETING_PURPOSE_LABELS[purpose].toUpperCase()}]`,
        `Đối tượng: ${MARKETING_AUDIENCE_LABELS[audience]}`,
        "",
        `1. Hook 3 giây đầu:`,
        `   - Text màn hình: "${pCfg.angle}"`,
        `   - Lời thoại: "${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}, giá ${priceText ?? "đang cập nhật"} — xem nhanh hiện trạng thực tế."`,
        "",
        `2. Cảnh quay thực tế (chỉ quay đúng thông tin đã xác nhận):`,
        `   - Cảnh 1 (0–8s): Mặt ngoài và lối vào thực tế.${prop.frontageM ? ` Mặt tiền ${prop.frontageM}m.` : ""}`,
        `   - Cảnh 2 (8–${dur === 15 ? 12 : 20}s): ${pCfg.sectionBlock}`,
        `   - Cảnh 3 (${dur === 15 ? "12–15s" : `20–${dur}s`}): Tóm tắt giá (${priceText ?? "Chưa cập nhật"}) và ${legalLine}`,
      ].join("\n");

      const caption = `${headline}. ${structureParts.slice(0, 2).join(" • ")}. ${pCfg.cta}`;
      return {
        platform,
        marketingPurpose: purpose,
        targetAudience: audience,
        generatorMode: this.mode,
        headline,
        body,
        caption,
        hashtags: `${baseHashtags} ${pCfg.tag} #ReviewNhaDat`.trim(),
        cta: pCfg.cta,
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "ZALO") {
      const headline = `${pCfg.angle}${locShort ? ` — ${locShort}` : ""}`;
      const body = [
        custCtx
          ? `Chào anh/chị ${custCtx.fullName}, em gửi thông tin căn ${prop.code}:`
          : `Gửi anh/chị thông tin ${typeLabel.toLowerCase()} (Mã ${prop.code}):`,
        locShort ? `• Vị trí: ${locShort}` : "• Vị trí: [Cần bổ sung]",
        priceText ? `• Giá chào: ${priceText}` : "• Giá chào: [Cần bổ sung]",
        areaText ? `• Diện tích: ${areaText}` : "• Diện tích: [Cần bổ sung]",
        `• ${legalLine}`,
        "",
        pCfg.sectionBlock,
      ].join("\n");

      return {
        platform,
        marketingPurpose: purpose,
        targetAudience: audience,
        generatorMode: this.mode,
        headline,
        body,
        caption: headline,
        hashtags: "",
        cta: pCfg.cta,
        missingFields,
        unverifiedWarnings,
      };
    }

    if (platform === "CHOTOT") {
      const headline = `${txLabel} ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` giá ${priceText}` : ""}`;
      const body = [
        `Mục đích phù hợp: ${MARKETING_PURPOSE_LABELS[purpose]} (${MARKETING_AUDIENCE_LABELS[audience]})`,
        `Loại hình: ${typeLabel} (${txLabel})`,
        `Khu vực: ${locShort ?? "[Cần bổ sung khu vực]"}`,
        `Giá chào: ${priceText ?? "[Cần bổ sung giá]"}`,
        `Diện tích: ${areaText ?? "[Cần bổ sung diện tích]"}`,
        legalLine,
        "",
        pCfg.sectionBlock,
        prop.notes ? `\nMô tả thêm: ${prop.notes}` : null,
      ]
        .filter((v): v is string => v !== null)
        .join("\n");

      return {
        platform,
        marketingPurpose: purpose,
        targetAudience: audience,
        generatorMode: this.mode,
        headline,
        body,
        caption: "",
        hashtags: "",
        cta: pCfg.cta,
        missingFields,
        unverifiedWarnings,
      };
    }

    // BATDONGSAN
    const headline = `${txLabel} ${typeLabel}${locShort ? ` ${locShort}` : ""}${areaText ? `, ${areaText}` : ""}${priceText ? `, giá ${priceText}` : ""} — ${MARKETING_PURPOSE_LABELS[purpose]}`;
    const body = [
      `${pCfg.angle}:`,
      "",
      `1. Vị trí: ${prop.fullAddress || locShort || "[Cần bổ sung địa chỉ/khu vực]"}.`,
      `2. Giá và diện tích: Giá chào ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (~${unitPriceText})` : ""}; diện tích ${areaText ?? "[Cần bổ sung]"}.`,
      `3. Kết cấu & thông số: ${structureParts.length > 0 ? structureParts.join("; ") : "[Cần bổ sung thông số thực tế]"}.`,
      `4. ${legalLine}`,
      `5. Phân tích phù hợp (${MARKETING_AUDIENCE_LABELS[audience]}):\n${pCfg.sectionBlock}`,
      prop.notes ? `6. Ghi chú bổ sung: ${prop.notes}` : null,
    ]
      .filter((v): v is string => v !== null)
      .join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: this.mode,
      headline,
      body,
      caption: "",
      hashtags: "",
      cta: pCfg.cta,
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
    options?: {
      tiktokDurationSec?: 15 | 30 | 60;
      marketingPurpose?: MarketingPurpose;
      targetAudience?: MarketingAudience;
      customerId?: string;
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

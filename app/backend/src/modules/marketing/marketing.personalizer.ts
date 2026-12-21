import {
  MARKETING_AUDIENCE_LABELS,
  MARKETING_PURPOSE_LABELS,
  type CanonicalPropertySnapshot,
  type CustomerPersonalizationContext,
  type GeneratedMarketingContent,
  type MarketingAudience,
  type MarketingPlatform,
  type MarketingPurpose,
} from "./marketing.service.js";

export interface PersonalizationOptions {
  tiktokDurationSec?: 15 | 30 | 60;
  marketingPurpose?: MarketingPurpose;
  targetAudience?: MarketingAudience;
  customerContext?: CustomerPersonalizationContext | null;
  customInstructions?: string;
}

interface AudienceStrategy {
  openingTarget: string;
  needsAddressed: string;
  benefitEmphasis: string;
  inspectionFocus: string;
  ctaSuffix: string;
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

/**
 * Strictly distinguishes VERIFIED legal status vs SOURCE_RECORDED vs NEEDS_VERIFICATION.
 * Never upgrades a source note (e.g. "Sổ đỏ") into an independently verified legal claim.
 */
function buildFactualLegalLine(prop: CanonicalPropertySnapshot): {
  line: string;
  isIndependentlyVerified: boolean;
} {
  const isIndependentlyVerified = prop.legalVerificationStatus === "VERIFIED";
  const recordedLegal =
    prop.legalInfo?.trim() ||
    (/(sổ đỏ|sổ hồng|giấy chứng nhận|vi bằng|hợp đồng mua bán)/i.test(
      prop.notes,
    )
      ? prop.notes.trim()
      : null);

  if (isIndependentlyVerified) {
    return {
      isIndependentlyVerified: true,
      line: recordedLegal
        ? `Pháp lý (đã xác minh): ${recordedLegal}.`
        : "Pháp lý: Đã xác minh hồ sơ trong hệ thống.",
    };
  }

  if (recordedLegal) {
    return {
      isIndependentlyVerified: false,
      line: `Thông tin pháp lý theo hồ sơ: ${recordedLegal}. Người mua cần kiểm tra giấy tờ gốc và tình trạng pháp lý trước khi giao dịch.`,
    };
  }

  return {
    isIndependentlyVerified: false,
    line: "Pháp lý: Chưa có thông tin xác minh — cần kiểm tra trực tiếp hồ sơ gốc trước khi giao dịch.",
  };
}

function buildAudienceStrategy(
  audience: MarketingAudience,
  prop: CanonicalPropertySnapshot,
  customInstructions?: string,
): AudienceStrategy {
  const areaText =
    prop.areaSqm !== null ? `${prop.areaSqm} m²` : "diện tích đang cập nhật";
  const floorsText = prop.floors ? `${prop.floors} tầng` : "kết cấu hiện trạng";
  const roomsText = prop.bedrooms
    ? `${prop.bedrooms} phòng ngủ`
    : "bố trí công năng theo hiện trạng";

  switch (audience) {
    case "YOUNG_FAMILY":
      return {
        openingTarget:
          "Gợi ý thực tế cho gia đình trẻ đang tìm nơi an cư gọn gàng",
        needsAddressed:
          "Ưu tiên không gian sinh hoạt vừa vặn, dễ sắp xếp nhịp sống hằng ngày và kiểm soát ngân sách rõ ràng.",
        benefitEmphasis: `Diện tích ${areaText} cùng ${floorsText} (${roomsText}) giúp gia đình trẻ dễ bố trí sinh hoạt chung và làm việc.`,
        inspectionFocus:
          "Nên xem trực tiếp ánh sáng tự nhiên, lối đi thực tế và hiện trạng bàn giao.",
        ctaSuffix: "để hai vợ chồng sắp xếp lịch xem nhà thực tế",
      };
    case "MULTI_GEN_FAMILY":
      return {
        openingTarget:
          "Lựa chọn không gian cho gia đình nhiều thế hệ cùng chung sống",
        needsAddressed:
          "Cần sự tách biệt riêng tư giữa các thế hệ nhưng vẫn có khu vực sinh hoạt chung thuận tiện.",
        benefitEmphasis: `Với diện tích ${areaText} và ${floorsText}, gia đình có thể cân nhắc phân chia tầng hợp lý cho ông bà và con cháu.`,
        inspectionFocus:
          "Nên khảo sát thực tế cầu thang, độ thông thoáng từng tầng và hiện trạng sử dụng.",
        ctaSuffix: "để cả gia đình cùng xem trực tiếp công năng từng tầng",
      };
    case "OWNER_OCCUPIER_BUYER":
      return {
        openingTarget:
          "Thông tin minh bạch cho người mua ở thực ưu tiên công năng rõ ràng",
        needsAddressed:
          "Tập trung vào thông số thật, vị trí cụ thể và mức giá chào rõ ràng để dễ cân đối tài chính.",
        benefitEmphasis: `Thông số nền (${areaText}, ${floorsText}) giúp người mua đánh giá nhanh mức độ phù hợp với nhu cầu ở hiện tại.`,
        inspectionFocus:
          "Nên kiểm tra hiện trạng kết cấu thực tế và đối chiếu giấy tờ gốc trực tiếp.",
        ctaSuffix: "để nhận thêm thông tin thực tế và hẹn lịch xem nhà",
      };
    case "SHORT_TERM_INVESTOR":
      return {
        openingTarget:
          "Thông số hiện trạng cho nhà đầu tư ngắn hạn tự thẩm định",
        needsAddressed:
          "Đặt trọng tâm vào mức giá chào, đơn giá/m² và các yếu tố rủi ro cần kiểm tra trước khi xuống tiền.",
        benefitEmphasis:
          "Cung cấp thẳng giá chào và thông số hiện có để nhà đầu tư tự đối chiếu mặt bằng giao dịch khu vực (không cam kết lợi nhuận hay thanh khoản).",
        inspectionFocus:
          "Cần tự kiểm tra giao dịch thực tế lân cận, chi phí sang tên/cải tạo và tính sẵn sàng pháp lý.",
        ctaSuffix: "để nhận thông số chi tiết phục vụ thẩm định",
      };
    case "LONG_TERM_INVESTOR":
      return {
        openingTarget: "Tài sản cân nhắc nắm giữ cho nhà đầu tư dài hạn",
        needsAddressed:
          "Ưu tiên đặc điểm tài sản, khu vực hiện hữu và các yếu tố sử dụng bền vững dài hạn.",
        benefitEmphasis: `Quỹ diện tích ${areaText} và ${floorsText} tại khu vực hiện hữu là dữ liệu nền để đánh giá nắm giữ dài hạn (không suy diễn quy hoạch tương lai).`,
        inspectionFocus:
          "Nên kiểm tra kỹ hồ sơ pháp lý, kết cấu hiện trạng và chi phí duy trì sở hữu.",
        ctaSuffix: "để trao đổi hồ sơ và khảo sát thực địa khu vực",
      };
    case "RENTAL_INVESTOR":
      return {
        openingTarget:
          "Hồ sơ hiện trạng cho nhà đầu tư quan tâm khai thác cho thuê",
        needsAddressed:
          "Tập trung vào kết cấu tầng, diện tích sử dụng và điều kiện vận hành thực tế cần kiểm tra.",
        benefitEmphasis: `Hiện trạng ${areaText}, ${floorsText} là cơ sở để nhà đầu tư tự khảo sát phương án khai thác (không tự ước tính doanh thu hay tỷ suất thuê).`,
        inspectionFocus:
          "Cần khảo sát nhu cầu thuê thực tế khu vực, hệ thống điện nước và chi phí vận hành.",
        ctaSuffix: "để khảo sát hiện trạng và tự đánh giá khả năng khai thác",
      };
    case "CHDV_DEVELOPER":
      return {
        openingTarget:
          "Dữ liệu hiện trạng cho nhà đầu tư nghiên cứu phát triển CHDV",
        needsAddressed:
          "Cung cấp đúng diện tích, mặt tiền, số tầng hiện hữu và các điều kiện pháp lý/quy hoạch bắt buộc xác minh.",
        benefitEmphasis: `Thông số nền (${areaText}, ${floorsText}) chỉ là cơ sở khảo sát ban đầu — không thay thế xác nhận quy hoạch hay giấy phép xây dựng.`,
        inspectionFocus:
          "BẮT BUỘC kiểm tra chỉ tiêu quy hoạch, mật độ xây dựng, số tầng được phép và yêu cầu PCCC tại cơ quan chức năng.",
        ctaSuffix: "để nhận thông số hiện trạng và hẹn khảo sát thực địa",
      };
    case "EXISTING_CUSTOMER":
      return {
        openingTarget: "Cập nhật nhanh một lựa chọn mới phù hợp để tham khảo",
        needsAddressed:
          "Trình bày gọn gàng, lịch sự, không thúc ép và không giả định lịch sử trao đổi chưa được ghi nhận.",
        benefitEmphasis:
          "Tóm gọn các thông số chính giúp anh/chị dễ đối chiếu với tiêu chí đang tìm kiếm.",
        inspectionFocus:
          "Anh/chị xem trước thông số cơ bản để cân nhắc có cần đi xem thực tế hay không.",
        ctaSuffix: "nếu thấy phù hợp để em gửi thêm hình ảnh và hẹn lịch xem",
      };
    case "SIMILAR_SEEKER":
      return {
        openingTarget:
          "Thêm lựa chọn minh bạch cho khách đang tìm sản phẩm cùng phân khúc",
        needsAddressed:
          "Giúp so sánh nhanh giá chào, diện tích và khu vực với các căn tương tự đang cân nhắc.",
        benefitEmphasis: `Thông số rõ ràng (${areaText}, ${floorsText}) giúp đối chiếu trực tiếp mà không cần suy đoán.`,
        inspectionFocus:
          "Nên đi xem thực tế để tự so sánh không gian và khu vực xung quanh.",
        ctaSuffix: "để đối chiếu thực tế và sắp xếp lịch xem",
      };
    case "CUSTOM":
    default: {
      const note = customInstructions?.trim();
      return {
        openingTarget: note
          ? `Gợi ý theo yêu cầu riêng: ${note}`
          : "Thông tin bất động sản biên soạn theo yêu cầu tùy chỉnh",
        needsAddressed: note
          ? `Trọng tâm theo yêu cầu người đăng: "${note}" trên nền dữ liệu thực tế của tài sản.`
          : "Trình bày trung lập, rõ ràng các thông số hiện có của bất động sản.",
        benefitEmphasis: note
          ? `Đối chiếu trực tiếp yêu cầu "${note}" với hiện trạng ${areaText}, ${floorsText}.`
          : `Tập trung vào dữ liệu thực tế (${areaText}, ${floorsText}) và các điểm cần xác minh.`,
        inspectionFocus:
          "Cần kiểm tra thực tế hiện trạng và hồ sơ pháp lý trước khi giao dịch.",
        ctaSuffix: "để trao đổi thêm chi tiết và hẹn lịch xem thực tế",
      };
    }
  }
}

export function generatePersonalizedMarketingContent(
  prop: CanonicalPropertySnapshot,
  platform: MarketingPlatform,
  options?: PersonalizationOptions,
): Omit<GeneratedMarketingContent, "quality"> {
  const purpose: MarketingPurpose = options?.marketingPurpose ?? "OWNER_OCCUPIER";
  const audience: MarketingAudience =
    options?.targetAudience ?? "OWNER_OCCUPIER_BUYER";
  const isPrivateChannel = platform === "ZALO";
  const custCtx = isPrivateChannel ? (options?.customerContext ?? null) : null;
  const customNote = options?.customInstructions?.trim() || undefined;

  const txLabel = prop.transactionType === "RENT" ? "Cho thuê" : "Bán";
  const typeLabel = prop.propertyTypeLabel || "Bất động sản";
  const locShort = formatLocationShort(prop);
  const priceText = formatPriceVn(prop.priceVnd);
  const areaText = prop.areaSqm !== null ? `${prop.areaSqm} m²` : null;
  const unitPriceText =
    prop.unitPricePerSqm !== null
      ? `~${Number((prop.unitPricePerSqm / 1_000_000).toFixed(1))} triệu/m²`
      : null;

  const missingFields: string[] = [];
  const unverifiedWarnings: string[] = [];

  if (prop.priceVnd === null) missingFields.push("Giá chào (VND)");
  if (prop.areaSqm === null) missingFields.push("Diện tích (m²)");
  if (!locShort) missingFields.push("Khu vực / Địa chỉ (Phường, Tỉnh/TP)");
  if (!prop.frontageM) missingFields.push("Mặt tiền (m)");
  if (!prop.floors) missingFields.push("Số tầng / Kết cấu");
  if (!prop.legalInfo) missingFields.push("Chi tiết pháp lý");

  const legal = buildFactualLegalLine(prop);
  if (!legal.isIndependentlyVerified) {
    unverifiedWarnings.push(
      "Thông tin pháp lý chưa được xác minh độc lập — nội dung chỉ nêu theo hồ sơ hoặc nhắc kiểm tra giấy tờ gốc.",
    );
  }
  if (purpose === "SERVICE_APARTMENT_DEVELOPMENT") {
    unverifiedWarnings.push(
      "Nội dung CHDV chỉ phản ánh hiện trạng và ý tưởng tham khảo; bắt buộc kiểm tra quy hoạch & giấy phép xây dựng trước khi cam kết.",
    );
  }

  const structureParts = [
    areaText ? `Diện tích ${areaText}` : null,
    prop.frontageM ? `mặt tiền ${prop.frontageM}m` : null,
    prop.floors ? `kết cấu ${prop.floors} tầng` : null,
    prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : null,
    prop.bathrooms ? `${prop.bathrooms} phòng tắm` : null,
  ].filter((v): v is string => Boolean(v));

  const aud = buildAudienceStrategy(audience, prop, customNote);

  const locTag = prop.ward
    ? `#${prop.ward.replace(/\s+/g, "")}`
    : prop.province
      ? `#${prop.province.replace(/\s+/g, "")}`
      : "#BatDongSan";
  const baseHashtags = `${locTag} #${typeLabel.replace(/\s+/g, "")}`;

  let purposeHeadline: string;
  let purposeOpening: string;
  let purposeArguments: string[];
  let purposeTag: string;
  let cta: string;

  switch (purpose) {
    case "OWNER_OCCUPIER":
      purposeHeadline = `${txLabel} ${typeLabel}${locShort ? ` khu vực ${locShort}` : ""}${areaText ? ` (${areaText})` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. ${aud.needsAddressed}`;
      purposeArguments = [
        `• Công năng hiện có: ${aud.benefitEmphasis}`,
        `• Giá chào minh bạch: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}.`,
        `• ${legal.line}`,
        `• Lưu ý khi xem thực tế: ${aud.inspectionFocus}`,
      ];
      purposeTag = "#MuaOThuc";
      cta = `Nhắn tin hoặc bình luận (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "SHORT_TERM_INVESTMENT":
      purposeHeadline = `Cân nhắc đầu tư ngắn hạn: ${typeLabel}${locShort ? ` ${locShort}` : ""} — Giá chào ${priceText ?? "Thương lượng"}`;
      purposeOpening = `${aud.openingTarget}. Dữ liệu hiện trạng giúp nhà đầu tư tự đánh giá trước khi giao dịch (không cam kết lợi nhuận hay thanh khoản).`;
      purposeArguments = [
        `• Giá đầu vào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""} | ${structureParts.join(", ") || "[Cần bổ sung thông số]"}.`,
        `• Góc thẩm định: ${aud.benefitEmphasis}`,
        `• Rủi ro cần kiểm tra: ${aud.inspectionFocus}`,
        `• ${legal.line}`,
      ];
      purposeTag = "#DauTuNganHan";
      cta = `Inbox nhận bộ thông số hiện trạng (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "LONG_TERM_INVESTMENT":
      purposeHeadline = `Nắm giữ trung & dài hạn: ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${areaText ? `, ${areaText}` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. Đánh giá trên hiện trạng thực tế đã ghi nhận — không suy diễn quy hoạch hay dự án tương lai.`;
      purposeArguments = [
        `• Khu vực & hiện trạng: ${locShort ?? "[Cần bổ sung]"} — ${structureParts.join(", ") || "đang cập nhật"}.`,
        `• Luận điểm nắm giữ: ${aud.benefitEmphasis}`,
        `• Kiểm soát rủi ro: ${aud.inspectionFocus}`,
        `• ${legal.line}`,
      ];
      purposeTag = "#DauTuDaiHan";
      cta = `Liên hệ trực tiếp (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "SERVICE_APARTMENT_DEVELOPMENT":
      purposeHeadline = `Khảo sát tiềm năng CHDV: ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`;
      purposeOpening = `${aud.openingTarget}. Tách biệt rõ hiện trạng thực tế, ý tưởng tham khảo và các điểm pháp lý/quy hoạch bắt buộc xác minh.`;
      purposeArguments = [
        `[Thông tin hiện trạng]: ${structureParts.join(", ") || "[Cần bổ sung]"}; khu vực ${locShort ?? "[Cần bổ sung]"}; giá chào ${priceText ?? "[Cần bổ sung]"}.`,
        `[Ý tưởng khai thác tham khảo]: ${aud.benefitEmphasis} (Không tự ước tính số phòng, công suất thuê hay ROI.)`,
        `[Thông tin cần xác minh]: ${aud.inspectionFocus} ${legal.line}`,
      ];
      purposeTag = "#DauTuCHDV";
      cta = `Liên hệ (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "EXISTING_CUSTOMER_RETENTION":
      purposeHeadline = custCtx
        ? `Gửi anh/chị ${custCtx.fullName}: Căn ${prop.code}${locShort ? ` tại ${locShort}` : ""}`
        : `Cập nhật nguồn hàng mới (${prop.code}): ${typeLabel}${locShort ? ` tại ${locShort}` : ""}`;
      purposeOpening = custCtx
        ? `Chào anh/chị ${custCtx.fullName}, dựa trên tiêu chí đã lưu${custCtx.preferredLocation ? ` (${custCtx.preferredLocation})` : ""}${custCtx.budgetMaxVnd ? ` (≤ ${formatPriceVn(custCtx.budgetMaxVnd)})` : ""}, em gửi nhanh thông tin căn mới để anh/chị tham khảo.`
        : `Chào anh/chị, em cập nhật nhanh một căn mới trong kho hàng để anh/chị có thêm lựa chọn so sánh.`;
      purposeArguments = [
        `• Thông số chính: ${typeLabel} tại ${locShort ?? "[Cần bổ sung]"}, giá chào ${priceText ?? "[Cần bổ sung]"}, ${structureParts.join(", ") || "đang cập nhật"}.`,
        `• ${aud.benefitEmphasis}`,
        `• ${legal.line}`,
      ];
      purposeTag = "";
      cta = `Anh/chị xem qua thông số, ${aud.ctaSuffix} (Mã ${prop.code}).`;
      break;

    case "OTHER":
    default:
      purposeHeadline = `${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${areaText ? ` — ${areaText}` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. ${aud.needsAddressed}`;
      purposeArguments = [
        `• Thông số hiện trạng: ${structureParts.join(", ") || "[Cần bổ sung]"}.`,
        `• Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}.`,
        `• ${legal.line}`,
      ];
      purposeTag = "";
      cta = `Liên hệ trực tiếp (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;
  }

  // 1. FACEBOOK GROUPS — Community-oriented, scannable, no duplicate headline/CTA
  if (platform === "FACEBOOK_GROUPS") {
    const body = [
      purposeOpening,
      "",
      ...purposeArguments,
      "",
      `Anh/chị đang tìm khu vực ${locShort ?? "này"} thấy mức giá ${priceText ?? "hiện tại"} thế nào? Bình luận bên dưới hoặc nhắn tin để em gửi thêm thông tin thực tế nhé.`,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: purposeHeadline,
      body,
      caption: "",
      hashtags: `${baseHashtags} ${purposeTag}`.trim(),
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 2. TIKTOK — Shootable video script with duration-controlled voice-over word budget
  if (platform === "TIKTOK") {
    const dur = options?.tiktokDurationSec ?? 30;
    const isShort = dur === 15;
    const isLong = dur === 60;
    const midEnd = isShort ? 11 : dur === 30 ? 23 : 48;

    const hookVo = isShort
      ? `${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}, giá ${priceText ?? "thương lượng"}. Xem nhanh hiện trạng nhé!`
      : `${aud.openingTarget}. Cùng xem nhanh hiện trạng căn ${prop.code} tại ${locShort ?? "khu vực thực tế"}.`;

    const midVo = isShort
      ? `${areaText ?? "Diện tích thực tế"}, ${prop.floors ? `${prop.floors} tầng` : "kết cấu hiện hữu"}. Thông số chi tiết trên màn hình.`
      : isLong
        ? `${aud.benefitEmphasis} ${aud.inspectionFocus} ${legal.line}`
        : `${aud.benefitEmphasis} Lưu ý kiểm tra giấy tờ gốc khi xem trực tiếp.`;

    const outVo = `Quan tâm mã ${prop.code}, nhắn tin để hẹn xem nhà thực tế nhé.`;

    const body = [
      `[CONCEPT VIDEO TIKTOK — ${dur} GIÂY]`,
      `Mục đích: ${MARKETING_PURPOSE_LABELS[purpose]} | Đối tượng: ${MARKETING_AUDIENCE_LABELS[audience]}`,
      "",
      `CẢNH 1 (0–3s) — HOOK`,
      `• Visual / Camera: Quay góc rộng mặt ngoài và lối vào thực tế (máy giữ ổn định, ánh sáng tự nhiên).`,
      `• On-screen text: "${typeLabel}${locShort ? ` ${locShort}` : ""} | ${priceText ?? "Thương lượng"}"`,
      `• Voice-over: "${hookVo}"`,
      "",
      `CẢNH 2 (3–${midEnd}s) — HIỆN TRẠNG & TRỌNG TÂM`,
      `• Visual / Camera: Pan chậm từng không gian thực tế hiện có (không quay hạng mục chưa xác minh).`,
      `• On-screen text: "${structureParts.join(" · ") || "Thông số thực tế"}${unitPriceText ? ` · ${unitPriceText}` : ""}"`,
      `• Voice-over: "${midVo}"`,
      "",
      `CẢNH 3 (${midEnd}–${dur}s) — CHỐT & CTA`,
      `• Visual / Camera: Chuyển cảnh nhẹ về góc đẹp nhất hoặc mặt tiền thực tế.`,
      `• On-screen text: "Mã ${prop.code} · ${priceText ?? "Thương lượng"} · Inbox xem thực tế"`,
      `• Voice-over: "${outVo}"`,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `Kịch bản TikTok ${dur}s — ${purposeHeadline}`,
      body,
      caption: `Xem nhanh hiện trạng ${typeLabel.toLowerCase()} tại ${locShort ?? "TP.HCM"} (${areaText ?? "thực tế"}, ${priceText ?? "thương lượng"}). Mã tham chiếu: ${prop.code}.`,
      hashtags: `${baseHashtags} ${purposeTag} #ReviewNhaDat`.trim(),
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 3. ZALO — Concise, polite, natural direct message (no duplicate CTA, no hashtag spam)
  if (platform === "ZALO") {
    const body = [
      purposeOpening,
      "",
      `• Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
      `• Thông số: ${structureParts.join(", ") || "[Cần bổ sung]"}`,
      `• Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
      `• ${legal.line}`,
      "",
      aud.benefitEmphasis,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: purposeHeadline,
      body,
      caption: "",
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 4. CHỢ TỐT — Scannable classified listing (no repeated specs)
  if (platform === "CHOTOT") {
    const body = [
      `THÔNG SỐ CHÍNH`,
      `- Loại hình: ${typeLabel} (${txLabel})`,
      `- Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
      `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
      `- Hiện trạng: ${structureParts.join(" | ") || "[Cần bổ sung]"}`,
      `- ${legal.line}`,
      "",
      `MÔ TẢ NGẮN`,
      ...(purpose === "SERVICE_APARTMENT_DEVELOPMENT"
        ? purposeArguments
        : [
            aud.needsAddressed,
            aud.benefitEmphasis,
            `Lưu ý: ${aud.inspectionFocus}`,
          ]),
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `${txLabel} ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` ${locShort}` : ""}${priceText ? ` giá ${priceText}` : ""}`,
      body,
      caption: "",
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 5. BATDONGSAN.COM.VN — Professional, transparent, structured listing
  const body = [
    `1. TỔNG QUAN`,
    purposeOpening,
    "",
    `2. THÔNG SỐ BẤT ĐỘNG SẢN`,
    `- Khu vực: ${locShort ?? "[Cần bổ sung]"}.`,
    `- Diện tích & kết cấu: ${structureParts.join(", ") || "[Cần bổ sung]"}.`,
    `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}.`,
    "",
    `3. ĐÁNH GIÁ PHÙ HỢP (${MARKETING_PURPOSE_LABELS[purpose]} — ${MARKETING_AUDIENCE_LABELS[audience]})`,
    aud.benefitEmphasis,
    "",
    `4. PHÁP LÝ & ĐIỂM CẦN XÁC MINH`,
    `- ${legal.line}`,
    `- ${aud.inspectionFocus}`,
  ].join("\n");

  return {
    platform,
    marketingPurpose: purpose,
    targetAudience: audience,
    generatorMode: "DETERMINISTIC_TEMPLATE",
    headline: purposeHeadline,
    body,
    caption: "",
    hashtags: "",
    cta,
    missingFields,
    unverifiedWarnings,
  };
}

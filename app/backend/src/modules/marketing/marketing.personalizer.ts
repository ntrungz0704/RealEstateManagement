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

function buildAudienceStrategy(
  audience: MarketingAudience,
  prop: CanonicalPropertySnapshot,
  customInstructions?: string,
): AudienceStrategy {
  const areaText = prop.areaSqm !== null ? `${prop.areaSqm} m²` : "đang cập nhật diện tích";
  const floorsText = prop.floors ? `${prop.floors} tầng` : "kết cấu hiện trạng";
  const roomsText = prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : "bố trí công năng thực tế";

  switch (audience) {
    case "YOUNG_FAMILY":
      return {
        openingTarget: "Dành cho gia đình trẻ đang tìm tổ ấm thuận tiện sinh hoạt hằng ngày",
        needsAddressed:
          "Tối ưu nhịp sống hằng ngày cho vợ chồng trẻ: không gian gọn gàng, dễ bố trí sinh hoạt và di chuyển đi làm/đưa đón con theo vị trí thực tế.",
        benefitEmphasis: `Diện tích ${areaText} cùng ${roomsText} giúp gia đình trẻ dễ sắp xếp phòng sinh hoạt chung và góc làm việc mà không cần cải tạo phức tạp.`,
        inspectionFocus:
          "Nên kiểm tra trực tiếp ánh sáng tự nhiên, lối đi thực tế và khoảng cách di chuyển hằng ngày của gia đình.",
        ctaSuffix: "để hai vợ chồng sắp xếp lịch xem nhà thực tế cuối tuần này",
      };
    case "MULTI_GEN_FAMILY":
      return {
        openingTarget: "Gợi ý an cư rộng rãi cho gia đình nhiều thế hệ cùng chung sống",
        needsAddressed:
          "Ưu tiên sự tách biệt riêng tư giữa các thế hệ nhưng vẫn có khu vực sinh hoạt chung ấm cúng, thuận tiện cho cả người lớn tuổi và trẻ nhỏ.",
        benefitEmphasis: `Với diện tích ${areaText}, ${floorsText} và ${roomsText}, gia đình có thể phân bổ phòng tầng trệt/tầng trên hợp lý cho ông bà và con cháu.`,
        inspectionFocus:
          "Nên khảo sát thực tế độ dốc cầu thang, thông thoáng các tầng và khoảng không sinh hoạt chung.",
        ctaSuffix: "để cả gia đình cùng đến xem trực tiếp công năng từng tầng",
      };
    case "OWNER_OCCUPIER_BUYER":
      return {
        openingTarget: "Lựa chọn thực tế cho người mua ở thực ưu tiên công năng và vị trí rõ ràng",
        needsAddressed:
          "Tập trung vào giá trị sử dụng thực, vị trí dễ đi lại và ngân sách minh bạch thay vì lời quảng cáo hoa mỹ.",
        benefitEmphasis: `Thông số thực tế (${areaText}, ${floorsText}) giúp người mua dễ hình dung ngay phương án dọn vào ở hoặc chỉnh trang nhẹ theo nhu cầu cá nhân.`,
        inspectionFocus:
          "Nên đối chiếu hiện trạng kết cấu, tình trạng bàn giao và giấy tờ pháp lý trực tiếp với chủ nhà.",
        ctaSuffix: "để nhận thông tin đầy đủ và đặt lịch xem nhà trực tiếp",
      };
    case "SHORT_TERM_INVESTOR":
      return {
        openingTarget: "Thông tin thẩm định cho nhà đầu tư ngắn hạn quan tâm mức giá chào thực tế",
        needsAddressed:
          "Tập trung vào đơn giá chào, vị trí tiếp cận và các yếu tố thực tế ảnh hưởng đến khả năng giao dịch trong ngắn hạn.",
        benefitEmphasis:
          "Trình bày thẳng dữ liệu giá chào và diện tích hiện có để nhà đầu tư tự đối chiếu với mặt bằng giao dịch thực tế cùng khu vực (không cam kết lợi nhuận hay thanh khoản).",
        inspectionFocus:
          "Cần tự thẩm định biên độ giá giao dịch gần nhất, chi phí sang tên/cải tạo và tính sẵn sàng của hồ sơ pháp lý.",
        ctaSuffix: "để nhận bộ thông số hiện trạng phục vụ thẩm định bài toán đầu tư",
      };
    case "LONG_TERM_INVESTOR":
      return {
        openingTarget: "Tài sản tích lũy cho nhà đầu tư trung và dài hạn",
        needsAddressed:
          "Chú trọng vị trí hiện hữu, đặc điểm quỹ đất/kết cấu và khả năng sử dụng bền vững trong nhiều năm.",
        benefitEmphasis: `Diện tích ${areaText} tại khu vực hiện hữu giúp duy trì giá trị sử dụng thực lâu dài (không suy diễn quy hoạch hay dự án hạ tầng chưa kiểm chứng).`,
        inspectionFocus:
          "Nên kiểm tra kỹ hồ sơ pháp lý, hiện trạng kết cấu chịu lực và chi phí bảo trì dài hạn.",
        ctaSuffix: "để trao đổi chi tiết hồ sơ và khảo sát thực địa khu vực",
      };
    case "RENTAL_INVESTOR":
      return {
        openingTarget: "Gợi ý cho nhà đầu tư khai thác cho thuê quan tâm công năng và khả năng vận hành",
        needsAddressed:
          "Đánh giá dựa trên số phòng, kết cấu tầng, lối đi và mức độ thuận tiện cho khách thuê thực tế.",
        benefitEmphasis: `Hiện trạng ${floorsText} (${roomsText}) là cơ sở để nhà đầu tư tự khảo sát phương án khai thác cho thuê phù hợp (không tự bịa doanh thu hay tỷ suất lợi nhuận).`,
        inspectionFocus:
          "Cần khảo sát thực tế nhu cầu thuê quanh khu vực, hiện trạng điện nước và chi phí vận hành.",
        ctaSuffix: "để khảo sát hiện trạng và tự đánh giá phương án khai thác cho thuê",
      };
    case "CHDV_DEVELOPER":
      return {
        openingTarget: "Hồ sơ hiện trạng dành cho nhà đầu tư nghiên cứu phát triển căn hộ dịch vụ (CHDV)",
        needsAddressed:
          "Cung cấp chính xác diện tích, mặt tiền, kết cấu hiện trạng và các điểm bắt buộc phải kiểm tra quy hoạch/PCCC trước khi đầu tư CHDV.",
        benefitEmphasis: `Thông số nền (${areaText}, ${floorsText}) giúp nhà đầu tư CHDV bước đầu khoanh vùng khảo sát — tuyệt đối không thay thế giấy phép xây dựng hay xác nhận quy hoạch.`,
        inspectionFocus:
          "BẮT BUỘC kiểm tra chỉ tiêu quy hoạch, mật độ xây dựng, số tầng được phép và tiêu chuẩn PCCC tại cơ quan chức năng.",
        ctaSuffix: "để nhận thông số hiện trạng và hẹn khảo sát thực địa kiểm tra điều kiện quy hoạch",
      };
    case "EXISTING_CUSTOMER":
      return {
        openingTarget: "Cập nhật riêng dành cho khách hàng đã từng trao đổi nhu cầu",
        needsAddressed:
          "Gửi thông tin ngắn gọn, tự nhiên, đúng trọng tâm để khách hàng dễ đối chiếu với tiêu chí đã tìm kiếm trước đó.",
        benefitEmphasis:
          "Chỉ nêu những thông số thực tế nổi bật của căn mới về kho hàng, không thúc ép và không bịa lịch sử trao đổi.",
        inspectionFocus:
          "Anh/chị có thể xem nhanh thông số cơ bản trước khi quyết định có sắp xếp đi xem thực tế hay không.",
        ctaSuffix: "nếu anh/chị thấy phù hợp để em gửi thêm hình ảnh và sắp xếp lịch xem",
      };
    case "SIMILAR_SEEKER":
      return {
        openingTarget: "Thêm một lựa chọn đáng cân nhắc cho khách đang tìm sản phẩm cùng phân khúc",
        needsAddressed:
          "Giúp khách hàng đang tìm các căn tương tự dễ dàng so sánh trực tiếp về giá chào, diện tích và vị trí thực tế.",
        benefitEmphasis: `Thông số minh bạch (${areaText}, ${floorsText}) giúp anh/chị đặt lên bàn cân nhanh với các căn đã xem mà không cần suy đoán.`,
        inspectionFocus:
          "Nên đi xem thực tế để so sánh trực tiếp cảm nhận không gian và khu vực xung quanh.",
        ctaSuffix: "để so sánh trực tiếp và hẹn lịch xem thực tế",
      };
    case "CUSTOM":
    default: {
      const note = customInstructions?.trim();
      return {
        openingTarget: note
          ? `Nội dung biên soạn theo yêu cầu riêng: ${note}`
          : "Thông tin bất động sản biên soạn theo nhu cầu tùy chỉnh",
        needsAddressed: note
          ? `Ưu tiên làm rõ yêu cầu của người đăng: "${note}" trên nền dữ liệu thực tế của BĐS.`
          : "Trình bày trung lập, rõ ràng các thông số hiện có của bất động sản.",
        benefitEmphasis: `Tập trung vào dữ liệu thực tế (${areaText}, ${floorsText}) và ghi chú rõ các mục cần xác minh.`,
        inspectionFocus: "Nên kiểm tra thực tế hiện trạng và hồ sơ pháp lý trước khi giao dịch.",
        ctaSuffix: "để trao đổi thêm thông tin chi tiết và hẹn lịch xem thực tế",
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
    : "Pháp lý: Đang cập nhật — cần xác minh trực tiếp khi xem thực tế.";

  const aud = buildAudienceStrategy(audience, prop, customNote);

  const locTag = prop.ward
    ? `#${prop.ward.replace(/\s+/g, "")}`
    : prop.province
      ? `#${prop.province.replace(/\s+/g, "")}`
      : "#BatDongSan";
  const baseHashtags = `${locTag} #${typeLabel.replace(/\s+/g, "")} #NhaDat`;

  // Purpose-specific core strategy (genuinely different headline, hook, argument structure, and CTA)
  let purposeHeadline: string;
  let purposeOpening: string;
  let purposeArguments: string[];
  let purposeTag: string;
  let cta: string;

  switch (purpose) {
    case "OWNER_OCCUPIER":
      purposeHeadline = `An cư thực tế: ${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${areaText ? ` (${areaText})` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. ${aud.needsAddressed}`;
      purposeArguments = [
        `• Công năng & không gian sống: ${aud.benefitEmphasis}`,
        `• Vị trí sinh hoạt: ${locShort ?? "[Cần bổ sung khu vực]"} — thuận tiện kết nối thực tế hằng ngày.`,
        `• Tài chính minh bạch: Giá chào ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (~${unitPriceText})` : ""}.`,
        `• Lưu ý khi đi xem: ${aud.inspectionFocus}`,
      ];
      purposeTag = "#MuaOThuc #AnCu";
      cta = `Liên hệ trực tiếp (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "SHORT_TERM_INVESTMENT":
      purposeHeadline = `Góc nhìn đầu tư ngắn hạn: ${typeLabel}${locShort ? ` ${locShort}` : ""} — Giá chào ${priceText ?? "Thương lượng"}`;
      purposeOpening = `${aud.openingTarget}. Dữ liệu hiện trạng để nhà đầu tư tự cân nhắc bài toán mua bán ngắn hạn (không cam kết lợi nhuận hay thanh khoản).`;
      purposeArguments = [
        `• Mức giá đầu vào: ${priceText ?? "[Cần bổ sung giá]"}${unitPriceText ? ` (tương đương ~${unitPriceText})` : ""} cho diện tích ${areaText ?? "[Cần bổ sung]"}.`,
        `• Cơ sở thẩm định: ${aud.benefitEmphasis}`,
        `• Rủi ro & yếu tố cần kiểm tra: ${aud.inspectionFocus}`,
        `• Trạng thái hồ sơ: ${legalLine}`,
      ];
      purposeTag = "#DauTuNganHan";
      cta = `Nhắn tin nhận thông số hiện trạng (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "LONG_TERM_INVESTMENT":
      purposeHeadline = `Tích lũy trung & dài hạn: ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${areaText ? `, ${areaText}` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. Đánh giá dựa trên giá trị sử dụng thực và hiện trạng đã ghi nhận — không suy diễn dự án hay quy hoạch tương lai chưa xác minh.`;
      purposeArguments = [
        `• Vị trí & giá trị nắm giữ: Tọa lạc tại ${locShort ?? "[Cần bổ sung]"} với hiện trạng ${structureParts.join(", ") || "đang cập nhật"}.`,
        `• Phân tích phù hợp dài hạn: ${aud.benefitEmphasis}`,
        `• Kiểm soát rủi ro nắm giữ: ${aud.inspectionFocus}`,
        `• ${legalLine}`,
      ];
      purposeTag = "#DauTuDaiHan #TichLuyTaiSan";
      cta = `Liên hệ (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "SERVICE_APARTMENT_DEVELOPMENT":
      purposeHeadline = `Khảo sát tiềm năng CHDV: ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`;
      purposeOpening = `${aud.openingTarget}. Bài viết tách rõ hiện trạng thực tế với ý tưởng tham khảo và các hạng mục pháp lý/quy hoạch bắt buộc phải xác minh.`;
      purposeArguments = [
        `[Thông tin hiện trạng]: ${structureParts.join(" | ") || "[Cần bổ sung diện tích, mặt tiền, số tầng]"}; vị trí ${locShort ?? "[Cần bổ sung]"}; giá chào ${priceText ?? "[Cần bổ sung]"}.`,
        `[Ý tưởng khai thác tham khảo]: ${aud.benefitEmphasis} (Không tự tính số phòng, công suất thuê hay ROI khi chưa có khảo sát thiết kế thực tế.)`,
        `[Thông tin cần xác minh]: ${aud.inspectionFocus} ${legalLine}`,
      ];
      purposeTag = "#DauTuCHDV #CanHoDichVu";
      cta = `Liên hệ (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;

    case "EXISTING_CUSTOMER_RETENTION":
      purposeHeadline = custCtx
        ? `Gửi anh/chị ${custCtx.fullName}: Căn mới ${prop.code}${locShort ? ` tại ${locShort}` : ""} phù hợp nhu cầu`
        : `Cập nhật nguồn hàng mới (${prop.code}): ${typeLabel}${locShort ? ` tại ${locShort}` : ""}`;
      purposeOpening = custCtx
        ? `Chào anh/chị ${custCtx.fullName}, dựa trên tiêu chí đã lưu${custCtx.preferredLocation ? ` (khu vực ${custCtx.preferredLocation})` : ""}${custCtx.budgetMaxVnd ? ` (ngân sách ≤ ${formatPriceVn(custCtx.budgetMaxVnd)})` : ""}, em cập nhật nhanh một căn mới khá sát nhu cầu để anh/chị tham khảo.`
        : `${aud.openingTarget}. Em gửi nhanh thông tin một căn mới cập nhật trong kho hàng để anh/chị có thêm lựa chọn so sánh.`;
      purposeArguments = [
        `• Điểm nổi bật: ${typeLabel} tại ${locShort ?? "[Cần bổ sung]"}, giá chào ${priceText ?? "[Cần bổ sung]"}, ${structureParts.join(", ") || "thông số đang cập nhật"}.`,
        `• Góc nhìn phù hợp: ${aud.benefitEmphasis}`,
        `• ${legalLine}`,
      ];
      purposeTag = "#CapNhatNguonHang";
      cta = `Anh/chị xem qua thông số, ${aud.ctaSuffix} (Mã ${prop.code}).`;
      break;

    case "OTHER":
    default:
      purposeHeadline = `${txLabel} ${typeLabel}${locShort ? ` tại ${locShort}` : ""}${areaText ? ` — ${areaText}` : ""}${priceText ? ` — ${priceText}` : ""}`;
      purposeOpening = `${aud.openingTarget}. ${aud.needsAddressed}`;
      purposeArguments = [
        `• Thông số hiện trạng: ${structureParts.join(" | ") || "[Cần bổ sung thông số]"}.`,
        `• Khu vực: ${locShort ?? "[Cần bổ sung khu vực]"}.`,
        `• Giá chào: ${priceText ?? "[Cần bổ sung giá]"}${unitPriceText ? ` (~${unitPriceText})` : ""}.`,
        `• ${legalLine}`,
      ];
      purposeTag = "";
      cta = `Liên hệ trực tiếp (Mã ${prop.code}) ${aud.ctaSuffix}.`;
      break;
  }

  // Platform-native composition (genuinely different formats)
  if (platform === "FACEBOOK_GROUPS") {
    const body = [
      purposeOpening,
      "",
      ...purposeArguments,
      prop.notes ? `\nGhi chú thực tế từ hồ sơ: ${prop.notes}` : null,
      "",
      "Anh/chị quan tâm có thể bình luận bên dưới hoặc nhắn tin trực tiếp để trao đổi thêm thông tin thực tế.",
    ]
      .filter((v): v is string => v !== null)
      .join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: purposeHeadline,
      body,
      caption: purposeHeadline,
      hashtags: `${baseHashtags} ${purposeTag}`.trim(),
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  if (platform === "TIKTOK") {
    const dur = options?.tiktokDurationSec ?? 30;
    const midEnd = dur === 15 ? 11 : dur === 30 ? 22 : 45;
    const body = [
      `[CONCEPT VIDEO TIKTOK — ${dur} GIÂY]`,
      `• Mục đích: ${MARKETING_PURPOSE_LABELS[purpose]} | Đối tượng: ${MARKETING_AUDIENCE_LABELS[audience]}`,
      "",
      `[CẢNH 1: 0–3s — HOOK MỞ ĐẦU]`,
      `• Hình ảnh: Quay toàn cảnh mặt ngoài / lối vào thực tế của căn ${typeLabel.toLowerCase()}.`,
      `• Chữ trên màn hình (On-screen): "${purposeHeadline}"`,
      `• Lời thoại (Voice-over): "${aud.openingTarget}. Cùng xem nhanh hiện trạng căn ${prop.code} tại ${locShort ?? "khu vực thực tế"}."`,
      "",
      `[CẢNH 2: 3–${midEnd}s — TRỌNG TÂM THEO MỤC ĐÍCH & ĐỐI TƯỢNG]`,
      `• Hình ảnh: Quay lần lượt không gian thực tế hiện có (${structureParts.join(", ") || "hiện trạng thực tế — không quay hạng mục chưa xác minh"}).`,
      `• Nội dung thoại chính:\n${purposeArguments.map((a) => `  ${a}`).join("\n")}`,
      "",
      `[CẢNH 3: ${midEnd}–${dur}s — TÓM TẮT & KÊU GỌI HÀNH ĐỘNG]`,
      `• Chữ trên màn hình: "Giá ${priceText ?? "Thương lượng"} | ${areaText ?? "Xem thực tế"} | Mã ${prop.code}"`,
      `• Lời thoại kết: "${cta}"`,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `Kịch bản TikTok (${dur}s): ${purposeHeadline}`,
      body,
      caption: `${purposeHeadline}. ${aud.openingTarget}. ${cta}`,
      hashtags: `${baseHashtags} ${purposeTag} #ReviewNhaDat #TikTokRealEstate`.trim(),
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  if (platform === "ZALO") {
    const body = [
      purposeOpening,
      "",
      ...purposeArguments.slice(0, 3),
      "",
      cta,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: purposeHeadline,
      body,
      caption: purposeHeadline,
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  if (platform === "CHOTOT") {
    const body = [
      `THÔNG TIN CƠ BẢN`,
      `- Loại hình: ${typeLabel} (${txLabel})`,
      `- Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
      `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (~${unitPriceText})` : ""}`,
      `- Thông số: ${structureParts.join(" | ") || "[Cần bổ sung]"}`,
      `- ${legalLine}`,
      "",
      `MÔ TẢ PHÙ HỢP (${MARKETING_PURPOSE_LABELS[purpose]} — ${MARKETING_AUDIENCE_LABELS[audience]})`,
      purposeOpening,
      ...purposeArguments,
      prop.notes ? `\nGhi chú thêm: ${prop.notes}` : null,
    ]
      .filter((v): v is string => v !== null)
      .join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `${txLabel} ${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` tại ${locShort}` : ""}${priceText ? ` giá ${priceText}` : ""} (${MARKETING_PURPOSE_LABELS[purpose]})`,
      body,
      caption: "",
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // BATDONGSAN
  const body = [
    `1. TỔNG QUAN & ĐỊNH HƯỚNG PHÙ HỢP`,
    purposeOpening,
    "",
    `2. THÔNG SỐ HIỆN TRẠNG`,
    `- Vị trí: ${prop.fullAddress || locShort || "[Cần bổ sung địa chỉ/khu vực]"}.`,
    `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (~${unitPriceText})` : ""}.`,
    `- Diện tích & kết cấu: ${structureParts.join("; ") || "[Cần bổ sung]"}.`,
    `- ${legalLine}`,
    "",
    `3. PHÂN TÍCH THEO MỤC ĐÍCH (${MARKETING_PURPOSE_LABELS[purpose].toUpperCase()}) & ĐỐI TƯỢNG (${MARKETING_AUDIENCE_LABELS[audience].toUpperCase()})`,
    ...purposeArguments,
    prop.notes ? `\n4. GHI CHÚ HỒ SƠ THỰC TẾ\n${prop.notes}` : null,
  ]
    .filter((v): v is string => v !== null)
    .join("\n");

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

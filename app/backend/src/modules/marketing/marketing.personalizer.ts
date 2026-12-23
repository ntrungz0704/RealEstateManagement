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

export type PropertyFactClassification =
  | "VERIFIED"
  | "SOURCE_RECORDED"
  | "NEEDS_VERIFICATION"
  | "MISSING";

export interface ClassifiedPropertyFact {
  key: string;
  label: string;
  value: string | null;
  classification: PropertyFactClassification;
}

export interface PropertyFactBundle {
  facts: Record<string, ClassifiedPropertyFact>;
  verified: ClassifiedPropertyFact[];
  sourceRecorded: ClassifiedPropertyFact[];
  needsVerification: ClassifiedPropertyFact[];
  missing: ClassifiedPropertyFact[];
  legalLine: string;
  legalShortLine: string;
  isLegalIndependentlyVerified: boolean;
  hasRoomLayoutData: boolean;
  priceText: string | null;
  areaText: string | null;
  unitPriceText: string | null;
  locShort: string | null;
  structureParts: string[];
}

interface MarketingAngle {
  angleName: string;
  hook: string;
  keyInsight: string;
  inspectionNote: string;
  zaloIntro: string;
  fbDiscussionQuestion: string;
}

export function formatPriceVn(priceVnd: number | null): string | null {
  if (priceVnd === null || !Number.isFinite(priceVnd)) return null;
  if (priceVnd >= 1_000_000_000) {
    return `${Number((priceVnd / 1_000_000_000).toFixed(2))} tỷ`;
  }
  if (priceVnd >= 1_000_000) {
    return `${Number((priceVnd / 1_000_000).toFixed(1))} triệu`;
  }
  return `${priceVnd.toLocaleString("vi-VN")} đ`;
}

export function formatLocationShort(prop: CanonicalPropertySnapshot): string | null {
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
 * Classifies every relevant Property fact into VERIFIED, SOURCE_RECORDED,
 * NEEDS_VERIFICATION, or MISSING. Never upgrades a source note (e.g. "Sổ đỏ")
 * into an independently verified legal claim.
 */
export function classifyPropertyFacts(
  prop: CanonicalPropertySnapshot,
): PropertyFactBundle {
  const isPropVerified = prop.verificationStatus === "VERIFIED";
  const isLegalVerified = prop.legalVerificationStatus === "VERIFIED";
  const priceText = formatPriceVn(prop.priceVnd);
  const areaText = prop.areaSqm !== null ? `${prop.areaSqm} m²` : null;
  const unitPriceText =
    prop.unitPricePerSqm !== null
      ? `~${Number((prop.unitPricePerSqm / 1_000_000).toFixed(1))} tr/m²`
      : null;
  const locShort = formatLocationShort(prop);

  const legalMatch = prop.notes.match(
    /(sổ đỏ\s*\/\s*sổ hồng|sổ hồng lâu dài|sổ hồng riêng|sổ đỏ|sổ hồng|giấy chứng nhận|hợp đồng mua bán|vi bằng)/i,
  );
  const recordedLegal =
    prop.legalInfo?.trim() ||
    (legalMatch ? legalMatch[1]!.replace(/\s+/g, " ").trim() : null);

  const legalClassification: PropertyFactClassification = isLegalVerified
    ? "VERIFIED"
    : recordedLegal
      ? "SOURCE_RECORDED"
      : "NEEDS_VERIFICATION";

  const legalLine = isLegalVerified
    ? recordedLegal
      ? `Pháp lý (đã xác minh): ${recordedLegal}.`
      : "Pháp lý: Đã xác minh hồ sơ trong hệ thống."
    : recordedLegal
      ? `Pháp lý theo hồ sơ nguồn: ${recordedLegal} (cần đối chiếu giấy tờ gốc khi xem nhà).`
      : "Pháp lý: Chưa có thông tin xác minh — cần kiểm tra trực tiếp hồ sơ gốc trước khi giao dịch.";

  const legalShortLine = isLegalVerified
    ? recordedLegal
      ? `Pháp lý đã xác minh: ${recordedLegal}`
      : "Pháp lý đã xác minh"
    : recordedLegal
      ? `Hồ sơ nguồn ghi nhận ${recordedLegal} (xem bản gốc trực tiếp)`
      : "Pháp lý cần kiểm tra bản gốc trực tiếp";

  const classifyValue = (
    key: string,
    label: string,
    value: string | null,
    verifiedFlag = isPropVerified,
  ): ClassifiedPropertyFact => ({
    key,
    label,
    value,
    classification: value
      ? verifiedFlag
        ? "VERIFIED"
        : "SOURCE_RECORDED"
      : "MISSING",
  });

  const factList: ClassifiedPropertyFact[] = [
    classifyValue("location", "Khu vực", locShort),
    classifyValue("price", "Giá chào", priceText),
    classifyValue("area", "Diện tích", areaText),
    classifyValue("unitPrice", "Đơn giá tham khảo", unitPriceText),
    classifyValue(
      "frontage",
      "Mặt tiền",
      prop.frontageM ? `${prop.frontageM}m` : null,
    ),
    classifyValue(
      "floors",
      "Kết cấu",
      prop.floors ? `${prop.floors} tầng` : null,
    ),
    classifyValue(
      "bedrooms",
      "Phòng ngủ",
      prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : null,
    ),
    classifyValue(
      "bathrooms",
      "Phòng tắm",
      prop.bathrooms ? `${prop.bathrooms} phòng tắm` : null,
    ),
    {
      key: "legal",
      label: "Pháp lý",
      value: recordedLegal,
      classification: legalClassification,
    },
    {
      key: "interiorLayout",
      label: "Bố trí phòng & hiện trạng bên trong",
      value: prop.bedrooms ? `${prop.bedrooms} PN` : null,
      classification: prop.bedrooms ? (isPropVerified ? "VERIFIED" : "SOURCE_RECORDED") : "NEEDS_VERIFICATION",
    },
  ];

  const facts: Record<string, ClassifiedPropertyFact> = {};
  for (const f of factList) facts[f.key] = f;

  const structureParts = [
    areaText ? `Diện tích ${areaText}` : null,
    prop.floors ? `kết cấu ${prop.floors} tầng` : null,
    prop.frontageM ? `mặt tiền ${prop.frontageM}m` : null,
    prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : null,
    prop.bathrooms ? `${prop.bathrooms} phòng tắm` : null,
  ].filter((v): v is string => Boolean(v));

  return {
    facts,
    verified: factList.filter((f) => f.classification === "VERIFIED"),
    sourceRecorded: factList.filter((f) => f.classification === "SOURCE_RECORDED"),
    needsVerification: factList.filter((f) => f.classification === "NEEDS_VERIFICATION"),
    missing: factList.filter((f) => f.classification === "MISSING"),
    legalLine,
    legalShortLine,
    isLegalIndependentlyVerified: isLegalVerified,
    hasRoomLayoutData: Boolean(prop.bedrooms || prop.bathrooms),
    priceText,
    areaText,
    unitPriceText,
    locShort,
    structureParts,
  };
}

/**
 * Builds a natural Vietnamese Marketing Angle grounded strictly in available facts.
 * Eliminates mechanical/report-style phrasing (E-01) and unsupported functional assumptions (E-03).
 */
function buildMarketingAngle(
  purpose: MarketingPurpose,
  audience: MarketingAudience,
  prop: CanonicalPropertySnapshot,
  bundle: PropertyFactBundle,
  customNote?: string,
  custCtx?: CustomerPersonalizationContext | null,
): MarketingAngle {
  const loc = bundle.locShort ?? "khu vực trung tâm";
  const typeLower = (prop.propertyTypeLabel || "bất động sản").toLowerCase();
  const price = bundle.priceText ?? "thương lượng";
  const unitPrice = bundle.unitPriceText ? ` (${bundle.unitPriceText})` : "";
  const area = bundle.areaText ?? "diện tích thực tế";
  const floors = prop.floors ? `${prop.floors} tầng` : "kết cấu hiện hữu";
  const frontage = prop.frontageM ? `mặt tiền ${prop.frontageM}m` : null;

  const honestLayoutGap = bundle.hasRoomLayoutData
    ? `Hiện trạng có ${[prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : null, prop.bathrooms ? `${prop.bathrooms} phòng tắm` : null].filter(Boolean).join(", ")}, anh/chị nên xem thực tế để đánh giá ánh sáng và lối đi.`
    : `Chi tiết bố trí phòng bên trong và đường trước nhà chưa cập nhật đủ trên hồ sơ, nên anh/chị cần xem thực tế để đánh giá độ phù hợp.`;

  // Purpose-specific Facebook discussion questions (solves E-04)
  const fbQuestionByPurpose: Record<MarketingPurpose, string> = {
    OWNER_OCCUPIER: `Với tầm giá ${price} ở khu ${loc}, anh/chị mua ở thực ưu tiên nhà sẵn ${floors} hay thích diện tích đất rộng hơn?`,
    SHORT_TERM_INVESTMENT: `Theo anh/chị đang theo dõi khu ${loc}, mức đơn giá ${bundle.unitPriceText ?? price} cho ${typeLower} sẵn ${floors} có còn dư địa thương lượng không?`,
    LONG_TERM_INVESTMENT: `Anh/chị giữ tài sản dài hạn khu ${loc} thường ưu tiên yếu tố nào trước: vị trí gắn đất, kết cấu sẵn ${floors} hay biên độ giá?`,
    SERVICE_APARTMENT_DEVELOPMENT: `Anh/chị làm CHDV khu ${loc} khi gặp căn ${area}, ${floors}${frontage ? `, ${frontage}` : ""} thường kiểm tra hạng mục kỹ thuật/PCCC nào đầu tiên?`,
    EXISTING_CUSTOMER_RETENTION: `Anh/chị đang theo dõi khu ${loc} thấy căn ${area}, ${floors} tầm ${price} này có sát tiêu chí đang tìm không?`,
    OTHER: customNote
      ? `Anh/chị quan tâm tiêu chí "${customNote}" ở khu ${loc} thấy thông số căn này thế nào?`
      : `Anh/chị đang tìm ${typeLower} khu ${loc} thấy thông số căn ${area}, ${floors} này có điểm nào cần hỏi thêm không?`,
  };

  // Audience × Purpose natural Vietnamese angles
  if (purpose === "SERVICE_APARTMENT_DEVELOPMENT" || audience === "CHDV_DEVELOPER") {
    return {
      angleName: "CHDV_FACTUAL_FEASIBILITY_CHECK",
      hook: `Gửi anh/chị nghiên cứu khai thác CHDV xem nhanh hiện trạng căn ${typeLower} ${area}, ${floors} tại ${loc} — giá chào ${price}${unitPrice}.`,
      keyInsight: frontage
        ? `Thông số nền gồm ${area}, ${floors}, ${frontage} — đây là dữ kiện ban đầu để khảo sát; đặc biệt cần đánh giá kỹ lối đi, chỗ để xe và tiêu chuẩn PCCC với ${frontage}.`
        : `Thông số nền gồm ${area}, ${floors} — chỉ là dữ kiện khảo sát ban đầu, không ước tính trước số phòng hay dòng tiền khi chưa kiểm tra thực địa.`,
      inspectionNote:
        "Bắt buộc kiểm tra quy hoạch, chỉ tiêu xây dựng, lối thoát hiểm/PCCC và đối chiếu giấy tờ gốc trực tiếp.",
      zaloIntro: `Chào anh/chị, bên em có căn ${typeLower} khu ${loc} (${area}, ${floors}) giá chào ${price} để anh/chị khảo sát phương án khai thác:`,
      fbDiscussionQuestion: fbQuestionByPurpose.SERVICE_APARTMENT_DEVELOPMENT,
    };
  }

  if (purpose === "SHORT_TERM_INVESTMENT" || audience === "SHORT_TERM_INVESTOR") {
    return {
      angleName: "SHORT_TERM_UNIT_PRICE_VALUATION",
      hook: `Gửi anh/chị đầu tư xem nhanh căn ${typeLower} ${area}, ${floors} khu ${loc} — giá chào ${price}${unitPrice} để tự đối chiếu mặt bằng giá.`,
      keyInsight: `Điểm cần cân đối ngay là đơn giá ${bundle.unitPriceText ?? price} trên nền đất ${area}, sẵn ${floors}${frontage ? ` và ${frontage}` : ""} (không cam kết lợi nhuận hay tốc độ ra hàng).`,
      inspectionNote: `${honestLayoutGap} Nên tự kiểm tra giao dịch thực tế lân cận và chi phí sang tên trước khi chốt giá.`,
      zaloIntro: `Chào anh/chị, em gửi nhanh thông số căn ${typeLower} khu ${loc} tầm ${price}${unitPrice} để anh/chị thẩm định giá:`,
      fbDiscussionQuestion: fbQuestionByPurpose.SHORT_TERM_INVESTMENT,
    };
  }

  if (purpose === "LONG_TERM_INVESTMENT" || audience === "LONG_TERM_INVESTOR") {
    return {
      angleName: "LONG_TERM_ASSET_HOLDING",
      hook: `Anh/chị đang tìm tài sản gắn đất giữ dài hạn khu ${loc} có thể xem qua căn ${typeLower} ${area}, sẵn ${floors}, giá chào ${price}.`,
      keyInsight: `Căn này có nền đất ${area}, kết cấu ${floors}${frontage ? `, ${frontage}` : ""} tại khu vực nội đô hiện hữu — phù hợp để tự đánh giá bài toán nắm giữ lâu dài (không suy diễn quy hoạch tương lai).`,
      inspectionNote: `${honestLayoutGap} Cần đối chiếu kỹ hồ sơ pháp lý gốc và hiện trạng kết cấu khi khảo sát.`,
      zaloIntro: `Chào anh/chị, bên em có căn ${typeLower} khu ${loc} (${area}, ${floors}) giá chào ${price}, gửi anh/chị xem nếu đang tìm tài sản giữ dài hạn:`,
      fbDiscussionQuestion: fbQuestionByPurpose.LONG_TERM_INVESTMENT,
    };
  }

  if (audience === "RENTAL_INVESTOR") {
    return {
      angleName: "RENTAL_CURRENT_STATE_SURVEY",
      hook: `Anh/chị tìm nhà phố khu ${loc} để khảo sát khai thác cho thuê có thể xem nhanh căn ${area}, sẵn ${floors}, giá chào ${price}.`,
      keyInsight: `Hiện trạng có sẵn ${floors} trên diện tích ${area}${frontage ? `, ${frontage}` : ""} — đủ thông số nền để anh/chị đi khảo sát nhu cầu thuê thực tế quanh khu vực (không tự ước tính doanh thu thuê).`,
      inspectionNote: `${honestLayoutGap} Nên kiểm tra hệ thống điện nước và giá thuê thực tế các căn lân cận.`,
      zaloIntro: `Chào anh/chị, em gửi nhanh căn ${typeLower} ${area}, ${floors} khu ${loc} (${price}) để anh/chị khảo sát phương án cho thuê:`,
      fbDiscussionQuestion: fbQuestionByPurpose[purpose],
    };
  }

  if (purpose === "EXISTING_CUSTOMER_RETENTION" || audience === "EXISTING_CUSTOMER") {
    const customerDisplayName = custCtx?.fullName.trim() || null;
    const customerPreferredLoc = custCtx?.preferredLocation?.trim() || null;
    const greeting = customerDisplayName
      ? `Chào anh/chị ${customerDisplayName}, dựa trên tiêu chí đã lưu${customerPreferredLoc ? ` (khu vực ${customerPreferredLoc})` : ""}${custCtx?.budgetMaxVnd ? ` (tầm ≤ ${formatPriceVn(custCtx.budgetMaxVnd)})` : ""}, em cập nhật nhanh căn ${typeLower} khu ${loc} để anh/chị tham khảo.`
      : `Chào anh/chị, bên em mới cập nhật căn ${typeLower} khu ${loc} (${area}, ${floors}, giá chào ${price}), gửi nhanh để anh/chị có thêm lựa chọn so sánh.`;
    return {
      angleName: "EXISTING_CUSTOMER_FOLLOWUP",
      hook: greeting,
      keyInsight: `Thông số gọn: ${area}, ${floors}${frontage ? `, ${frontage}` : ""}, giá chào ${price}${unitPrice}.`,
      inspectionNote: honestLayoutGap,
      zaloIntro: greeting,
      fbDiscussionQuestion: fbQuestionByPurpose.EXISTING_CUSTOMER_RETENTION,
    };
  }

  if (audience === "YOUNG_FAMILY") {
    return {
      angleName: "YOUNG_FAMILY_PRACTICAL_HOME",
      hook: `Anh/chị gia đình trẻ đang tìm ${typeLower} khu ${loc} tầm ${price} có sẵn ${floors} có thể tham khảo căn này.`,
      keyInsight: `Căn có diện tích ${area}, kết cấu sẵn ${floors}${frontage ? `, ${frontage}` : ""}, đơn giá khoảng ${bundle.unitPriceText ?? price} tại khu vực ${loc}.`,
      inspectionNote: honestLayoutGap,
      zaloIntro: `Chào anh/chị, bên em mới có căn ${typeLower} khu ${loc} (${area}, ${floors}) giá chào ${price}, gửi anh/chị xem có hợp nhu cầu ở không:`,
      fbDiscussionQuestion: fbQuestionByPurpose[purpose],
    };
  }

  if (audience === "MULTI_GEN_FAMILY") {
    return {
      angleName: "MULTI_GEN_VERTICAL_SCALE",
      hook: `Gia đình đông thành viên đang tìm ${typeLower} nhiều tầng khu ${loc} có thể xem qua căn ${area}, kết cấu ${floors}, giá chào ${price}.`,
      keyInsight: `Điểm đáng chú ý là quy mô sẵn ${floors} trên diện tích ${area}${frontage ? ` (${frontage})` : ""} — anh/chị nên đi xem trực tiếp cầu thang và mặt bằng từng tầng để cân đối nhu cầu sinh hoạt nhiều thế hệ.`,
      inspectionNote: honestLayoutGap,
      zaloIntro: `Chào anh/chị, bên em có căn ${typeLower} ${floors} (${area}) khu ${loc}, giá chào ${price} — gửi anh/chị tham khảo cho gia đình đông người:`,
      fbDiscussionQuestion: fbQuestionByPurpose[purpose],
    };
  }

  if (audience === "SIMILAR_SEEKER") {
    return {
      angleName: "SIMILAR_SEGMENT_BENCHMARK",
      hook: `Anh/chị đang so sánh các căn ${typeLower} tầm ${price} khu ${loc} có thể thêm căn ${area}, ${floors} này vào danh sách đối chiếu.`,
      keyInsight: `Mức giá chào ${price}${unitPrice} cho quy mô ${area}, ${floors}${frontage ? `, ${frontage}` : ""} giúp anh/chị dễ so trực tiếp với các căn cùng phân khúc đang xem.`,
      inspectionNote: honestLayoutGap,
      zaloIntro: `Chào anh/chị, em gửi thêm một căn cùng phân khúc khu ${loc} (${area}, ${floors}, ${price}) để anh/chị tiện so sánh:`,
      fbDiscussionQuestion: fbQuestionByPurpose[purpose],
    };
  }

  if (audience === "CUSTOM" && customNote) {
    return {
      angleName: "CUSTOM_DIRECTIVE_GROUNDED",
      hook: `Chia sẻ nhanh căn ${typeLower} khu ${loc} (${area}, ${floors}, giá chào ${price}) theo trọng tâm: ${customNote}.`,
      keyInsight: `Dữ kiện thực tế hiện có gồm ${area}, ${floors}${frontage ? `, ${frontage}` : ""}, giá chào ${price}${unitPrice} để đối chiếu trực tiếp với yêu cầu "${customNote}".`,
      inspectionNote: honestLayoutGap,
      zaloIntro: `Chào anh/chị, em gửi nhanh căn ${typeLower} khu ${loc} (${area}, ${floors}, ${price}) theo yêu cầu "${customNote}":`,
      fbDiscussionQuestion: fbQuestionByPurpose[purpose],
    };
  }

  // Default: OWNER_OCCUPIER_BUYER
  return {
    angleName: "OWNER_OCCUPIER_CORE_FACTS",
    hook: `Anh/chị đang tìm mua ${typeLower} ở thực khu ${loc} tầm ${price} có thể tham khảo căn ${area}, sẵn ${floors} này.`,
    keyInsight: `Căn có diện tích ${area}, kết cấu ${floors}${frontage ? `, ${frontage}` : ""}, giá chào ${price}${unitPrice} tại ${loc}.`,
    inspectionNote: honestLayoutGap,
    zaloIntro: `Chào anh/chị, bên em mới cập nhật căn ${typeLower} khu ${loc} (${area}, ${floors}) giá chào ${price}, gửi anh/chị tham khảo nhanh:`,
    fbDiscussionQuestion: fbQuestionByPurpose[purpose],
  };
}

/**
 * Platform-native CTA builder (solves E-02).
 * Never emits "bình luận" / "comment" on Zalo, Chợ Tốt, or Batdongsan.com.vn.
 */
function buildPlatformCta(
  platform: MarketingPlatform,
  purpose: MarketingPurpose,
  code: string,
): string {
  switch (platform) {
    case "FACEBOOK_GROUPS":
      return purpose === "SHORT_TERM_INVESTMENT" || purpose === "LONG_TERM_INVESTMENT"
        ? `Anh/chị cần bộ thông số chi tiết hoặc hẹn khảo sát thực tế cứ bình luận bên dưới hoặc nhắn tin trực tiếp cho em (Mã ${code}).`
        : `Anh/chị quan tâm cứ bình luận bên dưới hoặc nhắn tin trực tiếp (Mã ${code}) để em gửi thêm thông tin và hẹn lịch xem nhà nhé.`;
    case "TIKTOK":
      return `Nhắn tin hoặc để lại bình luận mã ${code} để em gửi thông tin chi tiết và hẹn lịch xem thực tế nhé.`;
    case "ZALO":
      return `Anh/chị xem qua có phù hợp không, nhắn lại em gửi thêm thông tin và sắp lịch đi xem thực tế nhé (Mã ${code}).`;
    case "CHOTOT":
      return `Liên hệ trực tiếp qua tin nhắn Chợ Tốt hoặc gọi điện (Mã ${code}) để nhận thông tin chi tiết và hẹn xem nhà thực tế.`;
    case "BATDONGSAN":
    default:
      return `Quý khách quan tâm vui lòng liên hệ trực tiếp để nhận thông tin chi tiết và đặt lịch xem nhà thực tế (Mã tin: ${code}).`;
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
  const bundle = classifyPropertyFacts(prop);
  const { locShort, priceText, areaText, unitPriceText, structureParts } = bundle;

  const missingFields: string[] = [];
  const unverifiedWarnings: string[] = [];

  if (prop.priceVnd === null) missingFields.push("Giá chào (VND)");
  if (prop.areaSqm === null) missingFields.push("Diện tích (m²)");
  if (!locShort) missingFields.push("Khu vực / Địa chỉ (Phường, Tỉnh/TP)");
  if (!prop.frontageM) missingFields.push("Mặt tiền (m)");
  if (!prop.floors) missingFields.push("Số tầng / Kết cấu");
  if (!prop.legalInfo) missingFields.push("Chi tiết pháp lý");

  if (!bundle.isLegalIndependentlyVerified) {
    unverifiedWarnings.push(
      "Thông tin pháp lý chưa được xác minh độc lập — nội dung chỉ nêu theo hồ sơ nguồn và nhắc kiểm tra giấy tờ gốc.",
    );
  }
  if (purpose === "SERVICE_APARTMENT_DEVELOPMENT") {
    unverifiedWarnings.push(
      "Nội dung CHDV chỉ phản ánh hiện trạng và điểm cần khảo sát; bắt buộc kiểm tra quy hoạch, PCCC & giấy phép xây dựng trước khi cam kết.",
    );
  }

  const angle = buildMarketingAngle(
    purpose,
    audience,
    prop,
    bundle,
    customNote,
    custCtx,
  );
  const cta = buildPlatformCta(platform, purpose, prop.code);

  const locTag = prop.ward
    ? `#${prop.ward.replace(/\s+/g, "")}`
    : prop.province
      ? `#${prop.province.replace(/\s+/g, "")}`
      : "#BatDongSan";
  const purposeTagMap: Record<MarketingPurpose, string> = {
    OWNER_OCCUPIER: "#MuaOThuc",
    SHORT_TERM_INVESTMENT: "#DauTuNganHan",
    LONG_TERM_INVESTMENT: "#DauTuDaiHan",
    SERVICE_APARTMENT_DEVELOPMENT: "#KhaoSatCHDV",
    EXISTING_CUSTOMER_RETENTION: "",
    OTHER: "",
  };
  const baseHashtags = `${locTag} #${typeLabel.replace(/\s+/g, "")} ${purposeTagMap[purpose]}`.trim();

  const headlineByPurpose: Record<MarketingPurpose, string> = {
    OWNER_OCCUPIER: `${txLabel} ${typeLabel}${prop.floors ? ` ${prop.floors} tầng` : ""}${locShort ? ` khu ${locShort}` : ""}${areaText ? ` — ${areaText}` : ""}${priceText ? `, ${priceText}` : ""}`,
    SHORT_TERM_INVESTMENT: `${typeLabel}${areaText ? ` ${areaText}` : ""}${locShort ? ` khu ${locShort}` : ""} — Giá chào ${priceText ?? "Thương lượng"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
    LONG_TERM_INVESTMENT: `Giữ tài sản dài hạn: ${typeLabel}${locShort ? ` khu ${locShort}` : ""}${areaText ? ` (${areaText})` : ""}${priceText ? ` — ${priceText}` : ""}`,
    SERVICE_APARTMENT_DEVELOPMENT: `Khảo sát CHDV: ${typeLabel}${areaText ? ` ${areaText}` : ""}${prop.floors ? `, ${prop.floors} tầng` : ""}${locShort ? ` khu ${locShort}` : ""}${priceText ? ` (${priceText})` : ""}`,
    EXISTING_CUSTOMER_RETENTION: custCtx?.fullName.trim()
      ? `Gửi anh/chị ${custCtx.fullName.trim()}: ${typeLabel}${locShort ? ` khu ${locShort}` : ""} (${prop.code})`
      : `Cập nhật ${typeLabel}${locShort ? ` khu ${locShort}` : ""}${areaText ? ` (${areaText})` : ""} — Mã ${prop.code}`,
    OTHER: `${txLabel} ${typeLabel}${locShort ? ` khu ${locShort}` : ""}${areaText ? ` — ${areaText}` : ""}${priceText ? ` — ${priceText}` : ""}`,
  };
  const headline = headlineByPurpose[purpose];

  // CHDV mandatory 3-part block
  const chdvThreeParts = [
    `[Thông tin hiện trạng]: ${typeLabel} tại ${locShort ?? "[Cần bổ sung]"}; ${structureParts.join(", ") || "[Cần bổ sung]"}; giá chào ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}. ${bundle.legalLine}`,
    `[Điểm cần kiểm tra kỹ thuật]: ${angle.keyInsight}`,
    `[Thông tin cần xác minh]: ${angle.inspectionNote}`,
  ];

  // 1. FACEBOOK GROUPS — Natural community post with purpose-specific discussion hook
  if (platform === "FACEBOOK_GROUPS") {
    const specLines =
      purpose === "SHORT_TERM_INVESTMENT"
        ? [
            `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
            `- Quy mô: ${structureParts.join(", ") || "[Cần bổ sung]"}`,
            `- Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
            `- ${bundle.legalLine}`,
          ]
        : [
            `- Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
            `- Thông số: ${structureParts.join(", ") || "[Cần bổ sung]"}`,
            `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
            `- ${bundle.legalLine}`,
          ];

    const body = [
      angle.hook,
      "",
      ...(purpose === "SERVICE_APARTMENT_DEVELOPMENT" ? chdvThreeParts : specLines),
      "",
      ...(purpose === "SERVICE_APARTMENT_DEVELOPMENT"
        ? []
        : [angle.keyInsight, angle.inspectionNote, ""]),
      angle.fbDiscussionQuestion,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline,
      body,
      caption: "",
      hashtags: baseHashtags,
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 2. TIKTOK — Genuine shootable video script with strict voice-over word budget
  if (platform === "TIKTOK") {
    const dur = options?.tiktokDurationSec ?? 30;
    const isShort = dur === 15;
    const isLong = dur === 60;
    const midEnd = isShort ? 11 : dur === 30 ? 23 : 48;

    const hookVo = isShort
      ? `${typeLabel} ${locShort ?? "trung tâm"}, ${areaText ?? "thực tế"}, giá ${priceText ?? "thương lượng"}. Xem nhanh nhé!`
      : purpose === "SHORT_TERM_INVESTMENT"
        ? `Nhà đầu tư đang soi giá khu ${locShort ?? "trung tâm"} thì xem nhanh căn ${areaText ?? ""}, ${priceText ?? "thương lượng"} này nhé.`
        : audience === "MULTI_GEN_FAMILY"
          ? `Gia đình đông người đang tìm nhà ${prop.floors ? `${prop.floors} tầng` : "rộng"} khu ${locShort ?? "trung tâm"} thì xem nhanh căn này nhé.`
          : `Anh chị đang tìm ${typeLabel.toLowerCase()} khu ${locShort ?? "trung tâm"} tầm ${priceText ?? "hợp lý"} thì xem nhanh căn này nhé.`;

    const midVo = isShort
      ? `${areaText ?? "Diện tích thực tế"}, ${prop.floors ? `${prop.floors} tầng` : "kết cấu sẵn"}${prop.frontageM ? `, mặt tiền ${prop.frontageM} mét` : ""}. Thông số trên màn hình.`
      : isLong
        ? `${typeLabel} diện tích ${areaText ?? "thực tế"}, kết cấu ${prop.floors ? `${prop.floors} tầng` : "hiện hữu"}${prop.frontageM ? `, mặt tiền ${prop.frontageM} mét` : ""} tại ${locShort ?? "khu vực thực tế"}. Giá chào ${priceText ?? "thương lượng"}${unitPriceText ? `, khoảng ${unitPriceText}` : ""}. ${bundle.legalShortLine}. ${bundle.hasRoomLayoutData ? "Anh chị nên đi xem trực tiếp để đánh giá hiện trạng." : "Bố trí phòng bên trong chưa có bản vẽ chi tiết nên anh chị nên đi xem thực tế cho chắc."}`
        : `${typeLabel} ${areaText ?? "thực tế"}, ${prop.floors ? `${prop.floors} tầng` : "kết cấu sẵn"}${prop.frontageM ? `, mặt tiền ${prop.frontageM} mét` : ""}, giá chào ${priceText ?? "thương lượng"}${unitPriceText ? ` (${unitPriceText})` : ""}. ${bundle.legalShortLine}, bố trí bên trong anh chị nên xem trực tiếp cho chắc.`;

    const outVo = `Nhắn tin hoặc bình luận mã ${prop.code} để em gửi thông tin và hẹn lịch xem nhà nhé.`;

    const body = [
      `[KỊCH BẢN TIKTOK ${dur}s — MÃ ${prop.code}]`,
      `Mục đích: ${MARKETING_PURPOSE_LABELS[purpose]} | Đối tượng: ${MARKETING_AUDIENCE_LABELS[audience]}`,
      "",
      `CẢNH 1 (0–3s) — HOOK`,
      `• Visual / Camera: Quay góc rộng mặt ngoài ${prop.floors ? `${prop.floors} tầng` : "căn nhà"} và lối vào thực tế.`,
      `• On-screen text: "${typeLabel}${locShort ? ` ${locShort}` : ""} | ${priceText ?? "Thương lượng"}"`,
      `• Voice-over: "${hookVo}"`,
      "",
      `CẢNH 2 (3–${midEnd}s) — THÔNG SỐ & HIỆN TRẠNG`,
      `• Visual / Camera: Quay chậm phần ${prop.frontageM ? `mặt tiền ${prop.frontageM}m` : "mặt tiền"} và toàn cảnh bên ngoài (chỉ quay khu vực thực tế có sẵn).`,
      `• On-screen text: "${structureParts.join(" · ") || "Thông số thực tế"}${unitPriceText ? ` · ${unitPriceText}` : ""}"`,
      `• Voice-over: "${midVo}"`,
      "",
      `CẢNH 3 (${midEnd}–${dur}s) — CHỐT & CTA`,
      `• Visual / Camera: Chuyển cảnh về mặt tiền thực tế hoặc end-card mã ${prop.code}.`,
      `• On-screen text: "Mã ${prop.code} · ${priceText ?? "Thương lượng"} · Nhắn tin xem thực tế"`,
      `• Voice-over: "${outVo}"`,
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `Kịch bản TikTok ${dur}s — ${headline}`,
      body,
      caption: `Xem nhanh hiện trạng ${typeLabel.toLowerCase()} khu ${locShort ?? "TP.HCM"} (${areaText ?? "thực tế"}, ${priceText ?? "thương lượng"}). Mã tham chiếu: ${prop.code}.`,
      hashtags: `${baseHashtags} #ReviewNhaDat`.trim(),
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 3. ZALO — Concise 1-to-1 private advisory message (solves E-05, <= 95 words, no "bình luận")
  if (platform === "ZALO") {
    const body =
      purpose === "SERVICE_APARTMENT_DEVELOPMENT"
        ? [
            angle.zaloIntro,
            `- Hiện trạng: ${structureParts.join(", ") || "[Cần bổ sung]"} — giá chào ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}.`,
            `- ${bundle.legalShortLine}.`,
            `- Cần khảo sát kỹ ${prop.frontageM ? `mặt tiền ${prop.frontageM}m, ` : ""}quy hoạch và PCCC trước khi tính phương án CHDV.`,
          ].join("\n")
        : [
            angle.zaloIntro,
            `- ${structureParts.join(", ") || "[Cần bổ sung]"}`,
            `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
            `- ${bundle.legalShortLine}`,
            bundle.hasRoomLayoutData
              ? "Anh/chị xem qua thông số, cần thêm chi tiết cứ nhắn em nhé."
              : "Phần bố trí phòng bên trong cần xem thực tế để anh/chị đánh giá có hợp nhu cầu không.",
          ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `Tin nhắn Zalo (${prop.code}) — ${typeLabel}${locShort ? ` ${locShort}` : ""}`,
      body,
      caption: "",
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 4. CHỢ TỐT — Scannable classified listing (no "bình luận", no repeated specs)
  if (platform === "CHOTOT") {
    const body = [
      `THÔNG SỐ CHÍNH`,
      `- Loại hình: ${typeLabel} (${txLabel})`,
      `- Khu vực: ${locShort ?? "[Cần bổ sung]"}`,
      `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}`,
      `- Hiện trạng: ${structureParts.join(" | ") || "[Cần bổ sung]"}`,
      `- ${bundle.legalLine}`,
      "",
      `MÔ TẢ NGẮN`,
      ...(purpose === "SERVICE_APARTMENT_DEVELOPMENT"
        ? chdvThreeParts
        : [angle.keyInsight, `Lưu ý khi xem nhà: ${angle.inspectionNote}`]),
    ].join("\n");

    return {
      platform,
      marketingPurpose: purpose,
      targetAudience: audience,
      generatorMode: "DETERMINISTIC_TEMPLATE",
      headline: `${txLabel} ${typeLabel}${areaText ? ` ${areaText}` : ""}${prop.floors ? ` ${prop.floors} tầng` : ""}${locShort ? ` ${locShort}` : ""}${priceText ? ` giá ${priceText}` : ""}`,
      body,
      caption: "",
      hashtags: "",
      cta,
      missingFields,
      unverifiedWarnings,
    };
  }

  // 5. BATDONGSAN.COM.VN — Professional structured listing separating known facts vs verification items
  const body = [
    `1. TỔNG QUAN`,
    angle.hook,
    "",
    `2. THÔNG SỐ BẤT ĐỘNG SẢN`,
    `- Loại hình: ${typeLabel} (${txLabel}).`,
    `- Khu vực: ${locShort ?? "[Cần bổ sung]"}.`,
    `- Diện tích & kết cấu: ${structureParts.join(", ") || "[Cần bổ sung]"}.`,
    `- Giá chào: ${priceText ?? "[Cần bổ sung]"}${unitPriceText ? ` (${unitPriceText})` : ""}.`,
    `- ${bundle.legalLine}`,
    "",
    ...(purpose === "SERVICE_APARTMENT_DEVELOPMENT"
      ? [`3. THẨM ĐỊNH PHƯƠNG ÁN CHDV`, ...chdvThreeParts]
      : [
          `3. GÓC NHÌN PHÙ HỢP (${MARKETING_PURPOSE_LABELS[purpose]} — ${MARKETING_AUDIENCE_LABELS[audience]})`,
          angle.keyInsight,
          "",
          `4. LƯU Ý KHI XEM NHÀ THỰC TẾ`,
          `- ${angle.inspectionNote}`,
        ]),
  ].join("\n");

  return {
    platform,
    marketingPurpose: purpose,
    targetAudience: audience,
    generatorMode: "DETERMINISTIC_TEMPLATE",
    headline: `${headline} (Mã ${prop.code})`,
    body,
    caption: "",
    hashtags: "",
    cta,
    missingFields,
    unverifiedWarnings,
  };
}

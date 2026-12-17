import {
  normalizeVietnameseText,
  parseVietnameseNumber,
  stripVietnameseDiacritics,
} from "./naturalLanguageSearch.normalizer.js";
import type {
  NaturalLanguageFilters,
  NaturalLanguageParseResult,
  PropertyTypeConfigOption,
  RecognizedTerm,
} from "./naturalLanguageSearch.types.js";
import type {
  AvailabilityStatus,
  TransactionType,
  VerificationStatus,
} from "./property.service.js";

const PROPERTY_TYPE_SYNONYMS: Record<string, readonly string[]> = {
  TOWNHOUSE: ["nhà phố", "nha pho"],
  VILLA: ["biệt thự", "biet thu"],
  APARTMENT: ["căn hộ chung cư", "căn hộ", "chung cư", "can ho", "chung cu"],
  SHOPHOUSE: ["shophouse", "nhà phố thương mại"],
  RESIDENTIAL_LAND: ["đất ở", "đất nền", "đất thổ cư", "dat nen", "dat o"],
  PROJECT_LAND: ["đất dự án", "dat du an"],
  AGRICULTURAL_LAND: ["đất nông nghiệp", "dat nong nghiep"],
  OFFICE: ["văn phòng", "van phong"],
  RETAIL_SPACE: ["mặt bằng kinh doanh", "mặt bằng", "mat bang"],
  WAREHOUSE_FACTORY: ["kho xưởng", "nhà xưởng", "kho", "nha xuong"],
  SERVICED_APARTMENT: [
    "căn hộ dịch vụ",
    "phòng trọ",
    "can ho dich vu",
    "phong tro",
  ],
  OTHER_PROPERTY: ["loại hình khác"],
};

const STOP_WORDS = new Set([
  "tim",
  "kiếm",
  "kiem",
  "tìm",
  "nha",
  "nhà",
  "bds",
  "bất",
  "động",
  "sản",
  "có",
  "co",
  "và",
  "va",
  "tại",
  "tai",
  "ở",
  "o",
  "khu",
  "vực",
  "vuc",
  "giá",
  "gia",
  "diện",
  "tích",
  "dien",
  "tich",
  "từ",
  "tu",
  "đến",
  "den",
  "tới",
  "toi",
]);

function toVnd(amount: number, unit: string): number {
  const u = stripVietnameseDiacritics(unit.toLowerCase());
  if (u === "ty" || u === "ti") {
    return Math.round(amount * 1_000_000_000);
  }
  if (u === "trieu" || u === "tr") {
    return Math.round(amount * 1_000_000);
  }
  return Math.round(amount);
}

function formatPriceLabel(vnd: number): string {
  if (vnd >= 1_000_000_000) {
    const ty = vnd / 1_000_000_000;
    return `${Number.isInteger(ty) ? ty : ty.toFixed(2).replace(/\.?0+$/, "")} tỷ`;
  }
  if (vnd >= 1_000_000) {
    const tr = vnd / 1_000_000;
    return `${Number.isInteger(tr) ? tr : tr.toFixed(1).replace(/\.?0+$/, "")} triệu`;
  }
  return `${new Intl.NumberFormat("vi-VN").format(vnd)} ₫`;
}

export function parseNaturalLanguageQuery(
  rawQuery: string,
  propertyTypes: readonly PropertyTypeConfigOption[],
): NaturalLanguageParseResult {
  const originalQuery = rawQuery.trim();
  const normalizedQuery = normalizeVietnameseText(originalQuery);

  if (!normalizedQuery) {
    return {
      originalQuery,
      normalizedQuery,
      status: "FALLBACK",
      filters: {},
      recognizedTerms: [],
      unrecognizedTerms: [],
      warnings: ["Truy vấn tìm kiếm trống."],
    };
  }

  let working = normalizedQuery;
  const filters: NaturalLanguageFilters = {};
  const recognizedTerms: RecognizedTerm[] = [];
  const warnings: string[] = [];
  const unrecognizedTerms: string[] = [];
  let hasAmbiguity = false;

  const consumePattern = (regex: RegExp): RegExpMatchArray | null => {
    const match = working.match(regex);
    if (match && match[0]) {
      working = working.replace(match[0], " ").replace(/\s+/g, " ").trim();
      return match;
    }
    return null;
  };

  // 1. Unsupported attributes check (e.g. bedrooms) - do not invent filters
  const bedroomMatch = consumePattern(
    /(?<=^|\s)\d+\s*(?:phòng ngủ|phong ngu|pn)(?=\s|$)/i,
  );
  if (bedroomMatch) {
    unrecognizedTerms.push(bedroomMatch[0]);
    warnings.push(
      `Tiêu chí "${bedroomMatch[0]}" (số phòng ngủ) hiện chưa được hỗ trợ trong bộ lọc tìm kiếm.`,
    );
  }

  // 2. Verification status (longest match first)
  const verificationRules: Array<{
    regex: RegExp;
    value: VerificationStatus;
    label: string;
  }> = [
    {
      regex: /(?<=^|\s)(?:cần xác minh lại|can xac minh lai)(?=\s|$)/i,
      value: "NEEDS_REVERIFICATION",
      label: "Xác minh: Cần xác minh lại",
    },
    {
      regex: /(?<=^|\s)(?:đang xác minh|dang xac minh)(?=\s|$)/i,
      value: "IN_PROGRESS",
      label: "Xác minh: Đang xác minh",
    },
    {
      regex: /(?<=^|\s)(?:chưa xác minh|chua xac minh)(?=\s|$)/i,
      value: "UNVERIFIED",
      label: "Xác minh: Chưa xác minh",
    },
    {
      regex: /(?<=^|\s)(?:đã xác minh|da xac minh)(?=\s|$)/i,
      value: "VERIFIED",
      label: "Xác minh: Đã xác minh",
    },
  ];
  for (const rule of verificationRules) {
    const m = consumePattern(rule.regex);
    if (m) {
      filters.verificationStatus = rule.value;
      recognizedTerms.push({
        sourceText: m[0],
        filterKey: "verificationStatus",
        parsedValue: rule.value,
        displayLabel: rule.label,
      });
      break;
    }
  }

  // 3. Availability status
  const availabilityRules: Array<{
    regex: RegExp;
    value: AvailabilityStatus;
    label: string;
  }> = [
    {
      regex: /(?<=^|\s)(?:mới thu thập|moi thu thap)(?=\s|$)/i,
      value: "NEWLY_COLLECTED",
      label: "Khả dụng: Mới thu thập",
    },
    {
      regex: /(?<=^|\s)(?:đang cho thuê|dang cho thue)(?=\s|$)/i,
      value: "FOR_RENT",
      label: "Khả dụng: Đang cho thuê",
    },
    {
      regex: /(?<=^|\s)(?:đang bán|dang ban)(?=\s|$)/i,
      value: "FOR_SALE",
      label: "Khả dụng: Đang bán",
    },
    {
      regex: /(?<=^|\s)(?:tạm ngưng|tam ngung)(?=\s|$)/i,
      value: "ON_HOLD",
      label: "Khả dụng: Tạm ngưng",
    },
    {
      regex: /(?<=^|\s)(?:đã giao dịch|da giao dich)(?=\s|$)/i,
      value: "TRANSACTED",
      label: "Khả dụng: Đã giao dịch",
    },
    {
      regex: /(?<=^|\s)(?:không khả dụng|khong kha dung)(?=\s|$)/i,
      value: "UNAVAILABLE",
      label: "Khả dụng: Không khả dụng",
    },
  ];
  for (const rule of availabilityRules) {
    const m = consumePattern(rule.regex);
    if (m) {
      filters.availabilityStatus = rule.value;
      recognizedTerms.push({
        sourceText: m[0],
        filterKey: "availabilityStatus",
        parsedValue: rule.value,
        displayLabel: rule.label,
      });
      break;
    }
  }

  // 4. Transaction type (detect conflicts between SALE and RENT)
  const rentMatch = working.match(
    /(?<=^|\s)(?:cho thuê|cho thue|thuê|thue)(?=\s|$)/i,
  );
  const saleMatch = working.match(
    /(?<=^|\s)(?:cần mua|can mua|mua|bán nhà|ban nha|bán đất|ban dat|bán|ban)(?=\s|$)/i,
  );
  if (rentMatch && saleMatch) {
    hasAmbiguity = true;
    warnings.push(
      "Truy vấn chứa cả tiêu chí Mua/Bán và Cho thuê. Vui lòng chọn một loại giao dịch.",
    );
    working = working
      .replace(rentMatch[0], " ")
      .replace(saleMatch[0], " ")
      .replace(/\s+/g, " ")
      .trim();
  } else if (rentMatch) {
    const m = consumePattern(
      /(?<=^|\s)(?:cho thuê|cho thue|thuê|thue)(?=\s|$)/i,
    )!;
    const tx: TransactionType = "RENT";
    filters.transactionType = tx;
    recognizedTerms.push({
      sourceText: m[0],
      filterKey: "transactionType",
      parsedValue: tx,
      displayLabel: "Giao dịch: Cho thuê",
    });
  } else if (saleMatch) {
    const m = consumePattern(
      /(?<=^|\s)(?:cần mua|can mua|mua|bán nhà|ban nha|bán đất|ban dat|bán|ban)(?=\s|$)/i,
    )!;
    const tx: TransactionType = "SALE";
    filters.transactionType = tx;
    recognizedTerms.push({
      sourceText: m[0],
      filterKey: "transactionType",
      parsedValue: tx,
      displayLabel: "Giao dịch: Bán",
    });
  }

  // 5. Dynamic PropertyTypeConfig matching (longest alias first)
  const aliasPairs: Array<{
    code: string;
    displayName: string;
    alias: string;
  }> = [];
  for (const pt of propertyTypes) {
    const baseName = normalizeVietnameseText(pt.displayName);
    const aliases = new Set<string>([
      baseName,
      stripVietnameseDiacritics(baseName),
      ...(PROPERTY_TYPE_SYNONYMS[pt.code] ?? []),
    ]);
    for (const a of aliases) {
      if (a.length >= 3) {
        aliasPairs.push({
          code: pt.code,
          displayName: pt.displayName,
          alias: a,
        });
      }
    }
  }
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  for (const pair of aliasPairs) {
    const escaped = pair.alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|\\s)(${escaped})(?=\\s|$)`, "i");
    const m = working.match(regex);
    if (m && m[1]) {
      working = working.replace(m[1], " ").replace(/\s+/g, " ").trim();
      filters.propertyTypeCode = pair.code;
      recognizedTerms.push({
        sourceText: m[1].trim(),
        filterKey: "propertyTypeCode",
        parsedValue: pair.code,
        displayLabel: `Loại hình: ${pair.displayName}`,
      });
      break;
    }
  }

  // 6. Currency / Price range parsing
  const priceRangeMatch = consumePattern(
    /(?:từ|tu|khoảng|khoang)\s+(\d+(?:[.,]\d+)?)\s*(tỷ|ty|tỉ|ti|triệu|trieu|tr)?\s+(?:đến|den|tới|toi|-)\s+(\d+(?:[.,]\d+)?)\s*(tỷ|ty|tỉ|ti|triệu|trieu|tr)(?=\s|$)/i,
  );
  if (priceRangeMatch) {
    const n1 = parseVietnameseNumber(priceRangeMatch[1]!);
    const u1 = priceRangeMatch[2] ?? priceRangeMatch[4]!;
    const n2 = parseVietnameseNumber(priceRangeMatch[3]!);
    const u2 = priceRangeMatch[4]!;
    if (n1 !== null && n2 !== null) {
      const minVnd = toVnd(n1, u1);
      const maxVnd = toVnd(n2, u2);
      if (minVnd > maxVnd) {
        hasAmbiguity = true;
        warnings.push(
          "Khoảng giá không hợp lệ (giá tối thiểu lớn hơn giá tối đa).",
        );
      } else {
        filters.minPrice = minVnd;
        filters.maxPrice = maxVnd;
        recognizedTerms.push(
          {
            sourceText: priceRangeMatch[0],
            filterKey: "minPrice",
            parsedValue: minVnd,
            displayLabel: `Giá từ: ${formatPriceLabel(minVnd)}`,
          },
          {
            sourceText: priceRangeMatch[0],
            filterKey: "maxPrice",
            parsedValue: maxVnd,
            displayLabel: `Giá đến: ${formatPriceLabel(maxVnd)}`,
          },
        );
      }
    }
  } else {
    const maxPriceMatch = consumePattern(
      /(?:dưới|duoi|nhỏ hơn|nho hon|tối đa|toi da|<=|<)\s*(\d+(?:[.,]\d+)?)\s*(tỷ|ty|tỉ|ti|triệu|trieu|tr)(?=\s|$)/i,
    );
    if (maxPriceMatch) {
      const n = parseVietnameseNumber(maxPriceMatch[1]!);
      if (n !== null) {
        const vnd = toVnd(n, maxPriceMatch[2]!);
        filters.maxPrice = vnd;
        recognizedTerms.push({
          sourceText: maxPriceMatch[0],
          filterKey: "maxPrice",
          parsedValue: vnd,
          displayLabel: `Giá tối đa: ${formatPriceLabel(vnd)}`,
        });
      }
    }

    const minPriceMatch = consumePattern(
      /(?:trên|tren|lớn hơn|lon hon|tối thiểu|toi thieu|>=|>)\s*(\d+(?:[.,]\d+)?)\s*(tỷ|ty|tỉ|ti|triệu|trieu|tr)(?=\s|$)/i,
    );
    if (minPriceMatch) {
      const n = parseVietnameseNumber(minPriceMatch[1]!);
      if (n !== null) {
        const vnd = toVnd(n, minPriceMatch[2]!);
        filters.minPrice = vnd;
        recognizedTerms.push({
          sourceText: minPriceMatch[0],
          filterKey: "minPrice",
          parsedValue: vnd,
          displayLabel: `Giá tối thiểu: ${formatPriceLabel(vnd)}`,
        });
      }
    }

    if (filters.minPrice === undefined && filters.maxPrice === undefined) {
      const singlePriceMatch = consumePattern(
        /(?:giá|gia|tầm|tam|khoảng|khoang)?\s*(\d+(?:[.,]\d+)?)\s*(tỷ|ty|tỉ|ti|triệu|trieu|tr)(?=\s|$)/i,
      );
      if (singlePriceMatch) {
        const n = parseVietnameseNumber(singlePriceMatch[1]!);
        if (n !== null) {
          const vnd = toVnd(n, singlePriceMatch[2]!);
          filters.maxPrice = vnd;
          recognizedTerms.push({
            sourceText: singlePriceMatch[0],
            filterKey: "maxPrice",
            parsedValue: vnd,
            displayLabel: `Giá tối đa: ${formatPriceLabel(vnd)}`,
          });
          warnings.push(
            `Mức giá "${singlePriceMatch[0].trim()}" được hiểu là giá tối đa (${formatPriceLabel(vnd)}).`,
          );
        }
      }
    }

    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice
    ) {
      hasAmbiguity = true;
      warnings.push("Khoảng giá mâu thuẫn (giá tối thiểu lớn hơn giá tối đa).");
      delete filters.minPrice;
      delete filters.maxPrice;
    }
  }

  // 7. Area range parsing
  const areaUnitPattern = "(?:m2|m²|mét vuông|met vuong)";
  const areaEndBoundary = "(?=\\s|$)";
  const areaRangeMatch = consumePattern(
    new RegExp(
      `(?:từ|tu|khoảng|khoang)\\s+(\\d+(?:[.,]\\d+)?)\\s*(?:${areaUnitPattern})?\\s+(?:đến|den|tới|toi|-)\\s+(\\d+(?:[.,]\\d+)?)\\s*${areaUnitPattern}${areaEndBoundary}`,
      "i",
    ),
  );
  if (areaRangeMatch) {
    const a1 = parseVietnameseNumber(areaRangeMatch[1]!);
    const a2 = parseVietnameseNumber(areaRangeMatch[2]!);
    if (a1 !== null && a2 !== null) {
      if (a1 <= 0 || a2 <= 0) {
        hasAmbiguity = true;
        warnings.push(
          "Khoảng diện tích không hợp lệ (diện tích phải lớn hơn 0).",
        );
      } else if (a1 > a2) {
        hasAmbiguity = true;
        warnings.push(
          "Khoảng diện tích không hợp lệ (diện tích tối thiểu lớn hơn tối đa).",
        );
      } else {
        filters.minArea = a1;
        filters.maxArea = a2;
        recognizedTerms.push(
          {
            sourceText: areaRangeMatch[0],
            filterKey: "minArea",
            parsedValue: a1,
            displayLabel: `DT từ: ${a1} m²`,
          },
          {
            sourceText: areaRangeMatch[0],
            filterKey: "maxArea",
            parsedValue: a2,
            displayLabel: `DT đến: ${a2} m²`,
          },
        );
      }
    }
  } else {
    const maxAreaMatch = consumePattern(
      new RegExp(
        `(?:dưới|duoi|nhỏ hơn|nho hon|tối đa|toi da|<=|<)\\s*(\\d+(?:[.,]\\d+)?)\\s*${areaUnitPattern}${areaEndBoundary}`,
        "i",
      ),
    );
    if (maxAreaMatch) {
      const a = parseVietnameseNumber(maxAreaMatch[1]!);
      if (a !== null && a > 0) {
        filters.maxArea = a;
        recognizedTerms.push({
          sourceText: maxAreaMatch[0],
          filterKey: "maxArea",
          parsedValue: a,
          displayLabel: `DT tối đa: ${a} m²`,
        });
      }
    }

    const minAreaMatch = consumePattern(
      new RegExp(
        `(?:trên|tren|lớn hơn|lon hon|tối thiểu|toi thieu|>=|>)\\s*(\\d+(?:[.,]\\d+)?)\\s*${areaUnitPattern}${areaEndBoundary}`,
        "i",
      ),
    );
    if (minAreaMatch) {
      const a = parseVietnameseNumber(minAreaMatch[1]!);
      if (a !== null && a > 0) {
        filters.minArea = a;
        recognizedTerms.push({
          sourceText: minAreaMatch[0],
          filterKey: "minArea",
          parsedValue: a,
          displayLabel: `DT tối thiểu: ${a} m²`,
        });
      }
    }

    if (
      filters.minArea !== undefined &&
      filters.maxArea !== undefined &&
      filters.minArea > filters.maxArea
    ) {
      hasAmbiguity = true;
      warnings.push(
        "Khoảng diện tích mâu thuẫn (diện tích tối thiểu lớn hơn tối đa).",
      );
      delete filters.minArea;
      delete filters.maxArea;
    }
  }

  // 8. District / Location parsing (explicit district markers only to prevent false positives)
  const districtNumMatch = consumePattern(
    /(?<=^|\s)(?:quận|quan|q\.?)\s*(\d{1,2})(?=\s|$)/i,
  );
  if (districtNumMatch) {
    const districtVal = `Quận ${districtNumMatch[1]}`;
    filters.district = districtVal;
    recognizedTerms.push({
      sourceText: districtNumMatch[0],
      filterKey: "district",
      parsedValue: districtVal,
      displayLabel: `Khu vực: ${districtVal}`,
    });
  } else {
    const namedDistrictMatch = consumePattern(
      /(?<=^|\s)(?:quận|quan)\s+([\p{L}]+(?:\s+[\p{L}]+){0,2})/iu,
    );
    if (namedDistrictMatch) {
      const rawName = namedDistrictMatch[1]!
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      const districtVal = `Quận ${rawName}`;
      filters.district = districtVal;
      recognizedTerms.push({
        sourceText: namedDistrictMatch[0],
        filterKey: "district",
        parsedValue: districtVal,
        displayLabel: `Khu vực: ${districtVal}`,
      });
    }
  }

  // 9. Collect remaining unrecognized non-stopword tokens
  const leftoverTokens = working
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
  if (leftoverTokens.length > 0) {
    unrecognizedTerms.push(leftoverTokens.join(" "));
  }

  const hasFilters = Object.keys(filters).length > 0;
  let status: NaturalLanguageParseResult["status"];
  if (hasAmbiguity) {
    status = "AMBIGUOUS";
  } else if (!hasFilters) {
    status = "FALLBACK";
  } else if (unrecognizedTerms.length > 0) {
    status = "PARTIAL";
  } else {
    status = "STRUCTURED";
  }

  return {
    originalQuery,
    normalizedQuery,
    status,
    filters,
    recognizedTerms,
    unrecognizedTerms,
    warnings,
    ...(status === "FALLBACK" ? { ftsQuery: originalQuery } : {}),
  };
}

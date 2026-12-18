/**
 * TQ-01 Synthetic Duplicate Matching Evaluation Script
 * Deterministic, local-only, zero external dependencies, synthetic data only.
 */

export const SYNTHETIC_PAIRS = [
  {
    id: "PAIR-01",
    category: "Clear duplicate (different sources)",
    expected: "DUPLICATE",
    a: {
      title: "Nhà phố 4 tầng đường Nguyễn Thị Thập, Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 7",
      ward: "Tân Phong",
      addressLine: "123 Nguyễn Thị Thập",
      areaSqm: 100,
      priceVnd: 12_500_000_000,
      externalUrl: "https://example-a.test/101",
    },
    b: {
      title: "Bán nhà phố 4 tầng 123 Nguyễn Thị Thập Q7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 7",
      ward: "Tân Phong",
      addressLine: "123 Nguyễn Thị Thập",
      areaSqm: 100,
      priceVnd: 12_500_000_000,
      externalUrl: "https://example-b.test/202",
    },
  },
  {
    id: "PAIR-02",
    category: "Near duplicate with formatting/accent differences",
    expected: "DUPLICATE",
    a: {
      title: "Căn hộ Thảo Điền Pearl 2PN",
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      province: "Hồ Chí Minh",
      district: "Quận 2",
      ward: "Thảo Điền",
      addressLine: "12 Quốc Hương",
      areaSqm: 85.5,
      priceVnd: 6_200_000_000,
      externalUrl: null,
    },
    b: {
      title: "Can ho Thao Dien Pearl 2PN",
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      province: "TP.HCM",
      district: "Quan 2",
      ward: "Thao Dien",
      addressLine: "12 Quoc Huong",
      areaSqm: 85.5,
      priceVnd: 6_200_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-03",
    category: "Same building, different units",
    expected: "NOT_DUPLICATE",
    a: {
      title: "Căn hộ Vinhomes Central Park A12.05",
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      province: "TP.HCM",
      district: "Bình Thạnh",
      ward: "Phường 22",
      addressLine: "208 Nguyễn Hữu Cảnh",
      areaSqm: 78,
      priceVnd: 6_500_000_000,
      externalUrl: null,
    },
    b: {
      title: "Căn hộ Vinhomes Central Park B08.02",
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      province: "TP.HCM",
      district: "Bình Thạnh",
      ward: "Phường 22",
      addressLine: "208 Nguyễn Hữu Cảnh",
      areaSqm: 112,
      priceVnd: 9_800_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-04",
    category: "Same address, different property types/areas",
    expected: "NOT_DUPLICATE",
    a: {
      title: "Đất nền mặt tiền Lê Văn Lương",
      transactionType: "SALE",
      propertyTypeCode: "RESIDENTIAL_LAND",
      province: "TP.HCM",
      district: "Nhà Bè",
      ward: "Phước Kiển",
      addressLine: "45 Lê Văn Lương",
      areaSqm: 200,
      priceVnd: 15_000_000_000,
      externalUrl: null,
    },
    b: {
      title: "Cho thuê mặt bằng tầng trệt 45 Lê Văn Lương",
      transactionType: "SALE",
      propertyTypeCode: "SHOPHOUSE",
      province: "TP.HCM",
      district: "Nhà Bè",
      ward: "Phước Kiển",
      addressLine: "45 Lê Văn Lương",
      areaSqm: 60,
      priceVnd: 5_000_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-05",
    category: "Same property with changed price",
    expected: "DUPLICATE",
    a: {
      title: "Biệt thự sân vườn Phú Mỹ Hưng",
      transactionType: "SALE",
      propertyTypeCode: "VILLA",
      province: "TP.HCM",
      district: "Quận 7",
      ward: "Tân Phú",
      addressLine: "88 Hà Huy Tập",
      areaSqm: 250,
      priceVnd: 35_000_000_000,
      externalUrl: null,
    },
    b: {
      title: "Biệt thự sân vườn Phú Mỹ Hưng giảm giá",
      transactionType: "SALE",
      propertyTypeCode: "VILLA",
      province: "TP.HCM",
      district: "Quận 7",
      ward: "Tân Phú",
      addressLine: "88 Hà Huy Tập",
      areaSqm: 250,
      priceVnd: 33_500_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-06",
    category: "Same property with changed title",
    expected: "DUPLICATE",
    a: {
      title: "Bán gấp nhà hẻm xe hơi Lý Thường Kiệt",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 10",
      ward: "Phường 14",
      addressLine: "220/14 Lý Thường Kiệt",
      areaSqm: 64,
      priceVnd: 9_200_000_000,
      externalUrl: null,
    },
    b: {
      title: "Chính chủ cần bán nhà 220/14 Lý Thường Kiệt Q10",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 10",
      ward: "Phường 14",
      addressLine: "220/14 Lý Thường Kiệt",
      areaSqm: 64,
      priceVnd: 9_200_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-07",
    category: "SALE vs RENT hard conflict",
    expected: "NOT_DUPLICATE",
    a: {
      title: "Căn hộ Masteri Thảo Điền 2PN",
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      province: "TP.HCM",
      district: "Quận 2",
      ward: "Thảo Điền",
      addressLine: "159 Xa Lộ Hà Nội",
      areaSqm: 70,
      priceVnd: 4_800_000_000,
      externalUrl: null,
    },
    b: {
      title: "Cho thuê căn hộ Masteri Thảo Điền 2PN",
      transactionType: "RENT",
      propertyTypeCode: "APARTMENT",
      province: "TP.HCM",
      district: "Quận 2",
      ward: "Thảo Điền",
      addressLine: "159 Xa Lộ Hà Nội",
      areaSqm: 70,
      priceVnd: 18_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-08",
    category: "Different properties with similar price and area",
    expected: "NOT_DUPLICATE",
    a: {
      title: "Nhà phố khu dân cư Him Lam",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 7",
      ward: "Tân Hưng",
      addressLine: "15 Đường số 3",
      areaSqm: 100,
      priceVnd: 15_000_000_000,
      externalUrl: null,
    },
    b: {
      title: "Nhà phố khu Cityland Park Hills",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Gò Vấp",
      ward: "Phường 10",
      addressLine: "22 Đường số 8",
      areaSqm: 100,
      priceVnd: 15_000_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-09",
    category: "Incomplete address (district + area + price match)",
    expected: "POSSIBLE_DUPLICATE",
    a: {
      title: "Nhà phố gần Lotte Mart Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 7",
      ward: null,
      addressLine: null,
      areaSqm: 80,
      priceVnd: 8_500_000_000,
      externalUrl: null,
    },
    b: {
      title: "Bán nhà khu vực Lotte Q7 80m2",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 7",
      ward: null,
      addressLine: null,
      areaSqm: 80,
      priceVnd: 8_500_000_000,
      externalUrl: null,
    },
  },
  {
    id: "PAIR-10",
    category: "Missing price & area, matching street address",
    expected: "POSSIBLE_DUPLICATE",
    a: {
      title: "Nhà mặt tiền 50 Trần Hưng Đạo",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 1",
      ward: null,
      addressLine: "50 Trần Hưng Đạo",
      areaSqm: null,
      priceVnd: null,
      externalUrl: null,
    },
    b: {
      title: "Bán nhà 50 Trần Hưng Đạo Q1",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      province: "TP.HCM",
      district: "Quận 1",
      ward: null,
      addressLine: "50 Trần Hưng Đạo",
      areaSqm: null,
      priceVnd: null,
      externalUrl: null,
    },
  },
];

function norm(s) {
  if (!s) return "";
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluatePair(a, b) {
  // Hard conflict gates
  if (a.transactionType !== b.transactionType) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "TransactionType conflict" };
  }
  if (a.propertyTypeCode !== b.propertyTypeCode) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "PropertyTypeCode conflict" };
  }
  if (a.district && b.district && norm(a.district) !== norm(b.district)) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "District conflict" };
  }

  let score = 0;
  const signals = [];

  // Strong identity: exact URL
  if (a.externalUrl && b.externalUrl && a.externalUrl === b.externalUrl) {
    score += 100;
    signals.push("exact_url");
  }

  // Strong identity: normalized addressLine + district
  const addrA = norm(a.addressLine);
  const addrB = norm(b.addressLine);
  const hasExactAddr = addrA !== "" && addrB !== "" && addrA === addrB;
  if (hasExactAddr) {
    score += 45;
    signals.push("exact_address");
  } else if (a.district && b.district && norm(a.district) === norm(b.district)) {
    score += 15;
    signals.push("same_district");
  }

  // Supporting: area within 3%
  let areaMatch = false;
  if (a.areaSqm && b.areaSqm) {
    const diff = Math.abs(a.areaSqm - b.areaSqm) / Math.max(a.areaSqm, b.areaSqm);
    if (diff <= 0.03) {
      score += 25;
      areaMatch = true;
      signals.push("area_match");
    } else if (diff > 0.15) {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Area mismatch > 15%" };
    }
  }

  // Supporting: price within 10%
  if (a.priceVnd && b.priceVnd) {
    const diff = Math.abs(a.priceVnd - b.priceVnd) / Math.max(a.priceVnd, b.priceVnd);
    if (diff <= 0.1) {
      score += 15;
      signals.push("price_near");
    }
  }

  // Supporting: title token overlap
  const tokensA = new Set(norm(a.title).split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(norm(b.title).split(" ").filter((t) => t.length > 1));
  const inter = [...tokensA].filter((t) => tokensB.has(t)).length;
  const jaccard = inter / Math.max(1, new Set([...tokensA, ...tokensB]).size);
  if (jaccard >= 0.4) {
    score += 15;
    signals.push("title_overlap");
  }

  // High confidence requires strong identity (exact_url OR (exact_address AND area_match)) AND score >= 80
  if (
    score >= 80 &&
    (signals.includes("exact_url") || (hasExactAddr && areaMatch))
  ) {
    return { level: "HIGH", decision: "DUPLICATE", score, signals };
  }
  if (score >= 45) {
    return { level: "MEDIUM", decision: "POSSIBLE_DUPLICATE", score, signals };
  }
  return { level: "LOW", decision: "NOT_DUPLICATE", score, signals };
}

const results = SYNTHETIC_PAIRS.map((p) => {
  const actual = evaluatePair(p.a, p.b);
  return {
    id: p.id,
    category: p.category,
    expected: p.expected,
    actual: actual.decision,
    level: actual.level,
    score: actual.score,
    pass: actual.decision === p.expected,
  };
});

console.table(results);
const passed = results.filter((r) => r.pass).length;
console.log(`Summary: ${passed}/${results.length} pairs matched expected label.`);

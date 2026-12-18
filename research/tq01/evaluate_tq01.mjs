/**
 * TQ-01 Synthetic Duplicate Matching Evaluation Script (42 pairs + edge cases)
 * Deterministic, local-only, zero external dependencies, synthetic data only.
 */

const BASE_PROP = {
  transactionType: "SALE",
  propertyTypeCode: "TOWNHOUSE",
  province: "TP.HCM",
  district: "Quận 7",
  ward: "Tân Phong",
  addressLine: "123 Nguyễn Thị Thập",
  areaSqm: 100,
  priceVnd: 12_500_000_000,
  externalUrl: null,
};

function makePair(id, category, expected, expectedTier, rationale, aOverrides, bOverrides) {
  return {
    id,
    category,
    expected,
    expectedTier,
    rationale,
    a: { ...BASE_PROP, title: "Nhà phố 123 Nguyễn Thị Thập", ...aOverrides },
    b: { ...BASE_PROP, title: "Nhà phố 123 Nguyễn Thị Thập", ...bOverrides },
  };
}

export const SYNTHETIC_PAIRS = [
  // 1. Clear duplicates from different sources (4 pairs)
  makePair("PAIR-01", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Exact address, area, price, type", { externalUrl: "https://a.test/1" }, { externalUrl: "https://b.test/2" }),
  makePair("PAIR-02", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same villa, different source", { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }, { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }),
  makePair("PAIR-03", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same apartment with unit in title", { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Bán căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }),
  makePair("PAIR-04", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same rental shophouse", { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }, { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }),

  // 2. Formatting and Vietnamese diacritic differences (3 pairs)
  makePair("PAIR-05", "Formatting & diacritics", "DUPLICATE", "HIGH", "Unaccented vs accented", { title: "Can ho Thao Dien Pearl", district: "Quận 2", addressLine: "12 Quoc Huong", areaSqm: 85.5, priceVnd: 6.2e9 }, { title: "Căn hộ Thảo Điền Pearl", district: "Quan 2", addressLine: "12 Quốc Hương", areaSqm: 85.5, priceVnd: 6.2e9 }),
  makePair("PAIR-06", "Formatting & diacritics", "DUPLICATE", "HIGH", "Extra spaces and casing", { addressLine: "  123   NGUYỄN THỊ THẬP " }, { addressLine: "123 nguyễn thị thập" }),
  makePair("PAIR-07", "Formatting & diacritics", "DUPLICATE", "HIGH", "NFC vs NFD Unicode", { addressLine: "123 Nguyễn Thị Thập".normalize("NFC") }, { addressLine: "123 Nguyễn Thị Thập".normalize("NFD") }),

  // 3. Same building, different apartment units with similar areas (2 pairs)
  makePair("PAIR-08", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "Different unit IDs A12.05 vs B12.05", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6.2e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ B12.05", areaSqm: 80, priceVnd: 6.2e9 }),
  makePair("PAIR-09", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "Different unit IDs 08.01 vs 15.04", { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T1-08.01", areaSqm: 72, priceVnd: 5.1e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T2-15.04", areaSqm: 72, priceVnd: 5.1e9 }),

  // 4. Same building, different floors and unit identifiers (2 pairs)
  makePair("PAIR-10", "Same building, different floors/units", "NOT_DUPLICATE", "LOW", "Different areas & units", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 8 P.802", areaSqm: 78, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 20 P.2005", areaSqm: 112, priceVnd: 9.5e9 }),
  makePair("PAIR-11", "Same building, different floors/units", "NOT_DUPLICATE", "LOW", "Different floors", { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 5", areaSqm: 95, priceVnd: 5.5e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 18", areaSqm: 130, priceVnd: 8.2e9 }),

  // 5. Same street, different house numbers (2 pairs)
  makePair("PAIR-12", "Same street, different house numbers", "NOT_DUPLICATE", "LOW", "123 vs 125 Nguyễn Thị Thập", { addressLine: "123 Nguyễn Thị Thập" }, { addressLine: "125 Nguyễn Thị Thập" }),
  makePair("PAIR-13", "Same street, different house numbers", "NOT_DUPLICATE", "LOW", "220/14 vs 220/18", { addressLine: "220/14 Lý Thường Kiệt" }, { addressLine: "220/18 Lý Thường Kiệt" }),

  // 6. Same address, different property types (2 pairs)
  makePair("PAIR-14", "Same address, different property types", "NOT_DUPLICATE", "LOW", "LAND vs SHOPHOUSE", { propertyTypeCode: "RESIDENTIAL_LAND", areaSqm: 200, priceVnd: 15e9 }, { propertyTypeCode: "SHOPHOUSE", areaSqm: 60, priceVnd: 5e9 }),
  makePair("PAIR-15", "Same address, different property types", "NOT_DUPLICATE", "LOW", "OFFICE vs APARTMENT", { propertyTypeCode: "OFFICE", areaSqm: 150, priceVnd: 10e9 }, { propertyTypeCode: "APARTMENT", areaSqm: 80, priceVnd: 5e9 }),

  // 7. Same address, different transaction types (2 pairs)
  makePair("PAIR-16", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "Hard conflict SALE vs RENT", { transactionType: "SALE", priceVnd: 5e9 }, { transactionType: "RENT", priceVnd: 18e6 }),
  makePair("PAIR-17", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "Hard conflict RENT vs SALE", { transactionType: "RENT", priceVnd: 25e6 }, { transactionType: "SALE", priceVnd: 8e9 }),

  // 8. Same property with changed price (2 pairs)
  makePair("PAIR-18", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 4%", { priceVnd: 12_500_000_000 }, { priceVnd: 12_000_000_000 }),
  makePair("PAIR-19", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 15%", { priceVnd: 10_000_000_000 }, { priceVnd: 8_500_000_000 }),

  // 9. Same property with changed title (2 pairs)
  makePair("PAIR-20", "Same property with changed title", "DUPLICATE", "HIGH", "Different marketing title", { title: "Bán gấp nhà hẻm xe hơi" }, { title: "Chính chủ cần bán nhà 123 Nguyễn Thị Thập" }),
  makePair("PAIR-21", "Same property with changed title", "DUPLICATE", "HIGH", "Short vs descriptive title", { title: "Nhà Q7" }, { title: "Bán nhà phố 4 tầng 123 Nguyễn Thị Thập Quận 7" }),

  // 10. Missing address (2 pairs)
  makePair("PAIR-22", "Missing address", "POSSIBLE_DUPLICATE", "MEDIUM", "District + area + price match, no street", { addressLine: null, title: "Nhà gần Lotte Q7" }, { addressLine: null, title: "Bán nhà khu Lotte Quận 7" }),
  makePair("PAIR-23", "Missing address", "NOT_DUPLICATE", "LOW", "No street, different titles & prices", { addressLine: null, title: "Nhà hẻm Tân Quy", priceVnd: 5e9 }, { addressLine: null, title: "Biệt thự Phú Mỹ Hưng", priceVnd: 25e9 }),

  // 11. Missing area and price (2 pairs)
  makePair("PAIR-24", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, missing area/price", { areaSqm: null, priceVnd: null }, { areaSqm: null, priceVnd: null }),
  makePair("PAIR-25", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, one missing area", { areaSqm: null, priceVnd: 12e9 }, { areaSqm: 100, priceVnd: null }),

  // 12. Different administrative area naming conventions (2 pairs)
  makePair("PAIR-26", "Admin naming conventions", "DUPLICATE", "HIGH", "Q.7 vs Quận 7", { district: "Q.7" }, { district: "Quận 7" }),
  makePair("PAIR-27", "Admin naming conventions", "DUPLICATE", "HIGH", "Q2 vs Quan 2", { district: "Q2" }, { district: "Quan 2" }),

  // 13. Historical administrative boundary/name changes (2 pairs)
  makePair("PAIR-28", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 2 vs TP. Thủ Đức (requires canonical map)", { district: "Quận 2", addressLine: "12 Quốc Hương" }, { district: "TP. Thủ Đức", addressLine: "12 Quốc Hương" }),
  makePair("PAIR-29", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 9 vs TP. Thủ Đức", { district: "Quận 9", addressLine: "88 Lê Văn Việt" }, { district: "TP. Thủ Đức", addressLine: "88 Lê Văn Việt" }),

  // 14. Area inconsistencies between sources (2 pairs)
  makePair("PAIR-30", "Area inconsistency (minor 2%)", "DUPLICATE", "HIGH", "100 vs 102 m2", { areaSqm: 100 }, { areaSqm: 102 }),
  makePair("PAIR-31", "Area inconsistency (large 25%)", "NOT_DUPLICATE", "LOW", "100 vs 125 m2 (>15% mismatch)", { areaSqm: 100 }, { areaSqm: 125 }),

  // 15. Same URL with changed listing content (2 pairs)
  makePair("PAIR-32", "Same URL, changed content", "DUPLICATE", "HIGH", "Exact URL with query/slash normalization", { externalUrl: "https://site.test/p/100/?utm=1", priceVnd: 12e9 }, { externalUrl: "https://site.test/p/100", priceVnd: 11.5e9 }),
  makePair("PAIR-33", "Same URL, changed content", "DUPLICATE", "HIGH", "Exact URL, updated title", { externalUrl: "https://site.test/p/200", title: "Tin cũ" }, { externalUrl: "https://site.test/p/200", title: "Tin mới cập nhật" }),

  // 16. Different properties with similar prices and areas (2 pairs)
  makePair("PAIR-34", "Different properties, similar price & area", "NOT_DUPLICATE", "LOW", "Different districts", { district: "Quận 7", addressLine: "15 Đường số 3" }, { district: "Gò Vấp", addressLine: "22 Đường số 8" }),
  makePair("PAIR-35", "Different properties, similar price & area", "NOT_DUPLICATE", "LOW", "Same district, different streets", { addressLine: "10 Nguyễn Văn Linh" }, { addressLine: "99 Huỳnh Tấn Phát" }),

  // 17. Similar titles but different properties (2 pairs)
  makePair("PAIR-36", "Similar titles, different properties", "NOT_DUPLICATE", "LOW", "Different districts", { title: "Nhà phố đẹp giá tốt", district: "Quận 7", addressLine: "10 Đường A" }, { title: "Nhà phố đẹp giá tốt", district: "Bình Thạnh", addressLine: "20 Đường B" }),
  makePair("PAIR-37", "Similar titles, different properties", "NOT_DUPLICATE", "LOW", "Different areas", { title: "Nhà mặt tiền kinh doanh", addressLine: "10 Đường A", areaSqm: 60 }, { title: "Nhà mặt tiền kinh doanh", addressLine: "20 Đường B", areaSqm: 150 }),

  // 18. Incomplete or noisy source data (2 pairs)
  makePair("PAIR-38", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing district on one side", { district: null }, { district: "Quận 7" }),
  makePair("PAIR-39", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Invalid negative area treated as missing", { areaSqm: -10 }, { areaSqm: 100 }),

  // 19. Conflicting fields (2 pairs)
  makePair("PAIR-40", "Conflicting fields", "NOT_DUPLICATE", "LOW", "Different districts", { district: "Quận 1" }, { district: "Quận 3" }),
  makePair("PAIR-41", "Conflicting fields", "NOT_DUPLICATE", "LOW", "Different propertyTypeCode", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: "VILLA" }),

  // 20. Insufficient evidence (1 pair)
  makePair("PAIR-42", "Insufficient evidence", "NOT_DUPLICATE", "LOW", "Only district matches, everything else missing", { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS A" }, { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS B" }),
];

const DISTRICT_ALIASES = {
  "q.7": "quan 7",
  q7: "quan 7",
  "q.2": "quan 2",
  q2: "quan 2",
};

const HISTORICAL_BOUNDARY_MAP = {
  "quan 2": "tp thu duc",
  "quan 9": "tp thu duc",
  "thu duc": "tp thu duc",
};

function norm(s) {
  if (typeof s !== "string") return "";
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normDistrict(s) {
  const n = norm(s).replace(/\./g, "");
  return DISTRICT_ALIASES[n] ?? DISTRICT_ALIASES[norm(s)] ?? n;
}

function normUrl(u) {
  if (typeof u !== "string" || !u.trim()) return "";
  try {
    const parsed = new URL(u.trim());
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return u.trim().toLowerCase();
  }
}

function extractUnitToken(title) {
  const m = norm(title).match(/\b([a-z]?\d{1,2}\.\d{2}|p\.\d{3,4}|lau\s*\d+)\b/);
  return m ? m[1] : null;
}

export function evaluatePair(a, b) {
  if (!a || !b) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Malformed record" };
  }
  if (a.transactionType !== b.transactionType) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "TransactionType conflict" };
  }
  if (a.propertyTypeCode !== b.propertyTypeCode) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "PropertyTypeCode conflict" };
  }

  // Unit identifier conflict in same apartment building
  if (a.propertyTypeCode === "APARTMENT") {
    const unitA = extractUnitToken(a.title);
    const unitB = extractUnitToken(b.title);
    if (unitA && unitB && unitA !== unitB) {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Apartment unit mismatch" };
    }
  }

  const distA = normDistrict(a.district);
  const distB = normDistrict(b.district);
  let historicalBoundaryMatch = false;
  if (distA && distB && distA !== distB) {
    const canonA = HISTORICAL_BOUNDARY_MAP[distA] ?? distA;
    const canonB = HISTORICAL_BOUNDARY_MAP[distB] ?? distB;
    if (canonA === canonB) {
      historicalBoundaryMatch = true;
    } else {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "District conflict" };
    }
  }

  let score = 0;
  const signals = [];

  const urlA = normUrl(a.externalUrl);
  const urlB = normUrl(b.externalUrl);
  if (urlA && urlB && urlA === urlB) {
    score += 100;
    signals.push("exact_url");
  }

  const addrA = norm(a.addressLine);
  const addrB = norm(b.addressLine);
  if (addrA !== "" && addrB !== "" && addrA !== addrB) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Address mismatch" };
  }
  const hasExactAddr = addrA !== "" && addrB !== "" && addrA === addrB;
  if (hasExactAddr) {
    score += 45;
    signals.push("exact_address");
  } else if (distA && distB && distA === distB) {
    score += 15;
    signals.push("same_district");
  }

  const areaA = typeof a.areaSqm === "number" && Number.isFinite(a.areaSqm) && a.areaSqm > 0 ? a.areaSqm : null;
  const areaB = typeof b.areaSqm === "number" && Number.isFinite(b.areaSqm) && b.areaSqm > 0 ? b.areaSqm : null;
  let areaMatch = false;
  if (areaA && areaB) {
    const diff = Math.abs(areaA - areaB) / Math.max(areaA, areaB);
    if (diff <= 0.03) {
      score += 25;
      areaMatch = true;
      signals.push("area_match");
    } else if (diff > 0.15) {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Area mismatch > 15%" };
    }
  }

  const priceA = typeof a.priceVnd === "number" && Number.isFinite(a.priceVnd) && a.priceVnd > 0 ? a.priceVnd : null;
  const priceB = typeof b.priceVnd === "number" && Number.isFinite(b.priceVnd) && b.priceVnd > 0 ? b.priceVnd : null;
  if (priceA && priceB) {
    const diff = Math.abs(priceA - priceB) / Math.max(priceA, priceB);
    if (diff <= 0.1) {
      score += 15;
      signals.push("price_near");
    }
  }

  const tokensA = new Set(norm(a.title).split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(norm(b.title).split(" ").filter((t) => t.length > 1));
  const inter = [...tokensA].filter((t) => tokensB.has(t)).length;
  const jaccard = inter / Math.max(1, new Set([...tokensA, ...tokensB]).size);
  if (jaccard >= 0.4) {
    score += 15;
    signals.push("title_overlap");
  }

  if (
    !historicalBoundaryMatch &&
    score >= 80 &&
    (signals.includes("exact_url") ||
      (Boolean(distA && distB) && hasExactAddr && areaMatch))
  ) {
    return { level: "HIGH", decision: "DUPLICATE", score, signals };
  }
  if (score >= 45) {
    return { level: "MEDIUM", decision: "POSSIBLE_DUPLICATE", score, signals };
  }
  return { level: "LOW", decision: "NOT_DUPLICATE", score, signals };
}

// Evaluate all 42 pairs
const labels = ["DUPLICATE", "POSSIBLE_DUPLICATE", "NOT_DUPLICATE"];
const matrix = Object.fromEntries(
  labels.map((e) => [e, Object.fromEntries(labels.map((a) => [a, 0]))]),
);

let fpAutoMerge = 0;
let fnCount = 0;
let tpDup = 0;
let fpDup = 0;
let matched = 0;

for (const p of SYNTHETIC_PAIRS) {
  const res = evaluatePair(p.a, p.b);
  matrix[p.expected][res.decision]++;
  if (res.decision === p.expected) matched++;
  if (res.decision === "DUPLICATE" && p.expected !== "DUPLICATE") fpAutoMerge++;
  if (res.decision === "NOT_DUPLICATE" && p.expected === "DUPLICATE") fnCount++;
  if (res.decision === "DUPLICATE") {
    if (p.expected === "DUPLICATE") tpDup++;
    else fpDup++;
  }
}

const totalDupExpected = SYNTHETIC_PAIRS.filter((p) => p.expected === "DUPLICATE").length;
const highPrecision = tpDup / Math.max(1, tpDup + fpDup);
const dupRecall = tpDup / Math.max(1, totalDupExpected);

console.log(`Total pairs: ${SYNTHETIC_PAIRS.length}, Exact label matches: ${matched}/${SYNTHETIC_PAIRS.length}`);
console.log("Confusion Matrix (rows=expected, cols=actual):");
console.table(matrix);
console.log({
  highAutoMergePrecision: Number(highPrecision.toFixed(4)),
  duplicateRecall: Number(dupRecall.toFixed(4)),
  falsePositiveAutoMerges: fpAutoMerge,
  falseNegatives: fnCount,
});

if (fpAutoMerge > 0 || matched !== SYNTHETIC_PAIRS.length) {
  console.error("Evaluation assertions failed.");
  process.exitCode = 1;
}

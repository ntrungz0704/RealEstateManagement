/**
 * TQ-01 Synthetic Duplicate Matching Evaluation Script (56 pairs + edge cases)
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
  // 1-4: Clear duplicates (4)
  makePair("PAIR-01", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Exact address, area, price, type", { externalUrl: "https://a.test/1" }, { externalUrl: "https://b.test/2" }),
  makePair("PAIR-02", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same villa", { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }, { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }),
  makePair("PAIR-03", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same apartment unit", { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Bán căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }),
  makePair("PAIR-04", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same rental shophouse", { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }, { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }),

  // 5-7: Formatting & diacritics (3)
  makePair("PAIR-05", "Formatting & diacritics", "DUPLICATE", "HIGH", "Unaccented vs accented", { title: "Can ho Thao Dien Pearl", district: "Quận 2", addressLine: "12 Quoc Huong", areaSqm: 85.5, priceVnd: 6.2e9 }, { title: "Căn hộ Thảo Điền Pearl", district: "Quan 2", addressLine: "12 Quốc Hương", areaSqm: 85.5, priceVnd: 6.2e9 }),
  makePair("PAIR-06", "Formatting & diacritics", "DUPLICATE", "HIGH", "Extra spaces and casing", { addressLine: "  123   NGUYỄN THỊ THẬP " }, { addressLine: "123 nguyễn thị thập" }),
  makePair("PAIR-07", "Formatting & diacritics", "DUPLICATE", "HIGH", "NFC vs NFD Unicode", { addressLine: "123 Nguyễn Thị Thập".normalize("NFC") }, { addressLine: "123 Nguyễn Thị Thập".normalize("NFD") }),

  // 8-11: Same building, different units/floors (4)
  makePair("PAIR-08", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "A12.05 vs B12.05", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6.2e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ B12.05", areaSqm: 80, priceVnd: 6.2e9 }),
  makePair("PAIR-09", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "T1-08.01 vs T2-15.04", { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T1-08.01", areaSqm: 72, priceVnd: 5.1e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T2-15.04", areaSqm: 72, priceVnd: 5.1e9 }),
  makePair("PAIR-10", "Same building, different floors/units", "NOT_DUPLICATE", "LOW", "P.802 vs P.2005", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 8 P.802", areaSqm: 78, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 20 P.2005", areaSqm: 112, priceVnd: 9.5e9 }),
  makePair("PAIR-11", "Same building, different floors/units", "NOT_DUPLICATE", "LOW", "Different floors", { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 5", areaSqm: 95, priceVnd: 5.5e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 18", areaSqm: 130, priceVnd: 8.2e9 }),

  // 12-17: Address, propertyType, transactionType conflicts (6)
  makePair("PAIR-12", "Same street, different house numbers", "NOT_DUPLICATE", "LOW", "123 vs 125", { addressLine: "123 Nguyễn Thị Thập" }, { addressLine: "125 Nguyễn Thị Thập" }),
  makePair("PAIR-13", "Same street, different house numbers", "NOT_DUPLICATE", "LOW", "220/14 vs 220/18", { addressLine: "220/14 Lý Thường Kiệt" }, { addressLine: "220/18 Lý Thường Kiệt" }),
  makePair("PAIR-14", "Same address, different property types", "NOT_DUPLICATE", "LOW", "LAND vs SHOPHOUSE", { propertyTypeCode: "RESIDENTIAL_LAND", areaSqm: 200, priceVnd: 15e9 }, { propertyTypeCode: "SHOPHOUSE", areaSqm: 60, priceVnd: 5e9 }),
  makePair("PAIR-15", "Same address, different property types", "NOT_DUPLICATE", "LOW", "OFFICE vs APARTMENT", { propertyTypeCode: "OFFICE", areaSqm: 150, priceVnd: 10e9 }, { propertyTypeCode: "APARTMENT", areaSqm: 80, priceVnd: 5e9 }),
  makePair("PAIR-16", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "SALE vs RENT", { transactionType: "SALE", priceVnd: 5e9 }, { transactionType: "RENT", priceVnd: 18e6 }),
  makePair("PAIR-17", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "RENT vs SALE", { transactionType: "RENT", priceVnd: 25e6 }, { transactionType: "SALE", priceVnd: 8e9 }),

  // 18-21: Changed price / changed title (4)
  makePair("PAIR-18", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 4%", { priceVnd: 12_500_000_000 }, { priceVnd: 12_000_000_000 }),
  makePair("PAIR-19", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 15%", { priceVnd: 10_000_000_000 }, { priceVnd: 8_500_000_000 }),
  makePair("PAIR-20", "Same property with changed title", "DUPLICATE", "HIGH", "Different marketing title", { title: "Bán gấp nhà hẻm xe hơi" }, { title: "Chính chủ cần bán nhà 123 Nguyễn Thị Thập" }),
  makePair("PAIR-21", "Same property with changed title", "DUPLICATE", "HIGH", "Short vs descriptive title", { title: "Nhà Q7" }, { title: "Bán nhà phố 4 tầng 123 Nguyễn Thị Thập Quận 7" }),

  // 22-25: Missing address / area / price (4)
  makePair("PAIR-22", "Missing address", "POSSIBLE_DUPLICATE", "MEDIUM", "District + area + price match, no street", { addressLine: null, title: "Nhà gần Lotte Q7" }, { addressLine: null, title: "Bán nhà khu Lotte Quận 7" }),
  makePair("PAIR-23", "Missing address", "NOT_DUPLICATE", "LOW", "No street, different titles & prices", { addressLine: null, title: "Nhà hẻm Tân Quy", priceVnd: 5e9 }, { addressLine: null, title: "Biệt thự Phú Mỹ Hưng", priceVnd: 25e9 }),
  makePair("PAIR-24", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, missing area/price", { areaSqm: null, priceVnd: null }, { areaSqm: null, priceVnd: null }),
  makePair("PAIR-25", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, one missing area", { areaSqm: null, priceVnd: 12e9 }, { areaSqm: 100, priceVnd: null }),

  // 26-27: Admin naming conventions (2)
  makePair("PAIR-26", "Admin naming conventions", "DUPLICATE", "HIGH", "Q.7 vs Quận 7", { district: "Q.7" }, { district: "Quận 7" }),
  makePair("PAIR-27", "Admin naming conventions", "DUPLICATE", "HIGH", "Q2 vs Quan 2", { district: "Q2" }, { district: "Quan 2" }),

  // 28-30: Historical administrative boundaries (3)
  makePair("PAIR-28", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 2 vs TP. Thủ Đức (never HIGH)", { district: "Quận 2", addressLine: "12 Quốc Hương" }, { district: "TP. Thủ Đức", addressLine: "12 Quốc Hương" }),
  makePair("PAIR-29", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 9 vs TP. Thủ Đức (never HIGH)", { district: "Quận 9", addressLine: "88 Lê Văn Việt" }, { district: "TP. Thủ Đức", addressLine: "88 Lê Văn Việt" }),
  makePair("PAIR-30", "Historical boundary distinct former districts", "NOT_DUPLICATE", "LOW", "Quận 2 vs Quận 9 are distinct", { district: "Quận 2", addressLine: "12 Quốc Hương" }, { district: "Quận 9", addressLine: "12 Quốc Hương" }),

  // 31-32: Area inconsistencies (2)
  makePair("PAIR-31", "Area inconsistency (minor 2%)", "DUPLICATE", "HIGH", "100 vs 102 m2", { areaSqm: 100 }, { areaSqm: 102 }),
  makePair("PAIR-32", "Area inconsistency (large 25%)", "NOT_DUPLICATE", "LOW", "100 vs 125 m2 (>15% mismatch)", { areaSqm: 100 }, { areaSqm: 125 }),

  // 33-39: URL identity vs Property identity (7)
  makePair("PAIR-33", "Same URL, changed price", "DUPLICATE", "HIGH", "Query/slash normalized, same property", { externalUrl: "https://site.test/p/100/?utm=1", priceVnd: 12e9 }, { externalUrl: "https://site.test/p/100", priceVnd: 11.5e9 }),
  makePair("PAIR-34", "Same URL, changed title", "DUPLICATE", "HIGH", "Same URL & property, updated title", { externalUrl: "https://site.test/p/200", title: "Tin cũ" }, { externalUrl: "https://site.test/p/200", title: "Tin mới cập nhật" }),
  makePair("PAIR-35", "Same URL, changed address", "NOT_DUPLICATE", "LOW", "URL reused for different address", { externalUrl: "https://site.test/p/300", addressLine: "10 Đường A" }, { externalUrl: "https://site.test/p/300", addressLine: "99 Đường B" }),
  makePair("PAIR-36", "Same URL, changed unit", "NOT_DUPLICATE", "LOW", "URL reused for different apartment unit", { externalUrl: "https://site.test/p/400", propertyTypeCode: "APARTMENT", title: "Căn hộ A12.05" }, { externalUrl: "https://site.test/p/400", propertyTypeCode: "APARTMENT", title: "Căn hộ B08.02" }),
  makePair("PAIR-37", "Same URL, materially changed area", "NOT_DUPLICATE", "LOW", "URL reused, area 60 vs 150 m2", { externalUrl: "https://site.test/p/500", areaSqm: 60 }, { externalUrl: "https://site.test/p/500", areaSqm: 150 }),
  makePair("PAIR-38", "Different domains, identical path", "NOT_DUPLICATE", "LOW", "Different domains must not match URL", { externalUrl: "https://a.test/p/1", addressLine: "10 Đường A", district: "Quận 1" }, { externalUrl: "https://b.test/p/1", addressLine: "20 Đường B", district: "Quận 3" }),
  makePair("PAIR-39", "Invalid URLs", "DUPLICATE", "HIGH", "Invalid URLs ignored, address+area still match", { externalUrl: "not-a-url" }, { externalUrl: "also-invalid" }),

  // 40-44: Address variations & probable matches (5)
  makePair("PAIR-40", "Address prefix/abbreviation", "POSSIBLE_DUPLICATE", "MEDIUM", "Đ. vs Đường abbreviation", { addressLine: "123 Đ. Nguyễn Thị Thập" }, { addressLine: "123 Đường Nguyễn Thị Thập" }),
  makePair("PAIR-41", "Ward/district appended to address", "POSSIBLE_DUPLICATE", "MEDIUM", "One has ward appended", { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-42", "Missing house number", "POSSIBLE_DUPLICATE", "MEDIUM", "Street only vs numbered", { addressLine: "Nguyễn Thị Thập" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-43", "Different verified street names", "NOT_DUPLICATE", "LOW", "Different street names", { addressLine: "10 Nguyễn Văn Linh" }, { addressLine: "10 Huỳnh Tấn Phát" }),
  makePair("PAIR-44", "Similar titles, different districts", "NOT_DUPLICATE", "LOW", "Different districts", { title: "Nhà phố đẹp giá tốt", district: "Quận 7", addressLine: "10 Đường A" }, { title: "Nhà phố đẹp giá tốt", district: "Bình Thạnh", addressLine: "20 Đường B" }),

  // 45-56: Noisy, conflicting, insufficient, and numeric edge cases (12)
  makePair("PAIR-45", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing district on one side", { district: null }, { district: "Quận 7" }),
  makePair("PAIR-46", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Negative area treated as missing", { areaSqm: -10 }, { areaSqm: 100 }),
  makePair("PAIR-47", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Zero area treated as missing", { areaSqm: 0 }, { areaSqm: 100 }),
  makePair("PAIR-48", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "NaN/Infinity area treated as missing", { areaSqm: Number.NaN }, { areaSqm: Number.POSITIVE_INFINITY }),
  makePair("PAIR-49", "Noisy source data", "POSSIBLE_DUPLICATE", "MEDIUM", "Invalid numeric string area", { areaSqm: "abc" }, { areaSqm: 100 }),
  makePair("PAIR-50", "Conflicting fields", "NOT_DUPLICATE", "LOW", "Different districts", { district: "Quận 1" }, { district: "Quận 3" }),
  makePair("PAIR-51", "Conflicting fields", "NOT_DUPLICATE", "LOW", "Different propertyTypeCode", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: "VILLA" }),
  makePair("PAIR-52", "Insufficient evidence", "NOT_DUPLICATE", "LOW", "Only district matches", { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS A" }, { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS B" }),
  makePair("PAIR-53", "Insufficient evidence", "NOT_DUPLICATE", "LOW", "Empty titles and addresses", { addressLine: "", title: "" }, { addressLine: "", title: "" }),
  {
    id: "PAIR-54",
    category: "Malformed records",
    expected: "NOT_DUPLICATE",
    expectedTier: "LOW",
    rationale: "Null record A",
    a: null,
    b: {},
  },
  {
    id: "PAIR-55",
    category: "Malformed records",
    expected: "NOT_DUPLICATE",
    expectedTier: "LOW",
    rationale: "Undefined record B",
    a: {},
    b: undefined,
  },
  {
    id: "PAIR-56",
    category: "Malformed records",
    expected: "NOT_DUPLICATE",
    expectedTier: "LOW",
    rationale: "Empty objects",
    a: {},
    b: {},
  },
];

const DISTRICT_ALIASES = {
  "q.7": "quan 7",
  q7: "quan 7",
  "q.2": "quan 2",
  q2: "quan 2",
};

const HISTORICAL_PARENT_MAP = {
  "quan 2": "tp thu duc",
  "quan 9": "tp thu duc",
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
    return "";
  }
}

function extractUnitToken(title) {
  const m = norm(title).match(/\b([a-z]?\d{1,2}\.\d{2}|p\.\d{3,4}|lau\s*\d+)\b/);
  return m ? m[1] : null;
}

function classifyAddress(rawA, rawB) {
  const a = norm(rawA);
  const b = norm(rawB);
  if (!a || !b) return "INSUFFICIENT";
  if (a === b) return "EXACT";
  const stripNoise = (x) =>
    x
      .replace(/,.*$/, "")
      .replace(/\b(d\.|duong)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const sa = stripNoise(a);
  const sb = stripNoise(b);
  if (sa === sb || sa.includes(sb) || sb.includes(sa)) {
    return "PROBABLE";
  }
  return "CONTRADICTION";
}

export function evaluatePair(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Malformed record" };
  }
  if (!a.transactionType || !b.transactionType || a.transactionType !== b.transactionType) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "TransactionType conflict" };
  }
  if (!a.propertyTypeCode || !b.propertyTypeCode || a.propertyTypeCode !== b.propertyTypeCode) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "PropertyTypeCode conflict" };
  }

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
    // Only parent<->child (e.g. Quan 2 <-> TP Thu Duc), NEVER Quan 2 <-> Quan 9
    if (HISTORICAL_PARENT_MAP[distA] === distB || HISTORICAL_PARENT_MAP[distB] === distA) {
      historicalBoundaryMatch = true;
    } else {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "District conflict" };
    }
  }

  const addrStatus = classifyAddress(a.addressLine, b.addressLine);
  if (addrStatus === "CONTRADICTION") {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Address contradiction" };
  }

  const areaA = typeof a.areaSqm === "number" && Number.isFinite(a.areaSqm) && a.areaSqm > 0 ? a.areaSqm : null;
  const areaB = typeof b.areaSqm === "number" && Number.isFinite(b.areaSqm) && b.areaSqm > 0 ? b.areaSqm : null;
  let areaMatch = false;
  if (areaA && areaB) {
    const diff = Math.abs(areaA - areaB) / Math.max(areaA, areaB);
    if (diff <= 0.03) {
      areaMatch = true;
    } else if (diff > 0.15) {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, reason: "Area mismatch > 15%" };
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

  if (addrStatus === "EXACT") {
    score += 45;
    signals.push("exact_address");
  } else if (addrStatus === "PROBABLE") {
    score += 30;
    signals.push("probable_address");
  } else if (distA && distB && distA === distB) {
    score += 15;
    signals.push("same_district");
  }

  if (areaMatch) {
    score += 25;
    signals.push("area_match");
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
      (Boolean(distA && distB) && addrStatus === "EXACT" && areaMatch))
  ) {
    return { level: "HIGH", decision: "DUPLICATE", score, signals };
  }
  if (score >= 45) {
    return { level: "MEDIUM", decision: "POSSIBLE_DUPLICATE", score, signals };
  }
  return { level: "LOW", decision: "NOT_DUPLICATE", score, signals };
}

// Run evaluation
const labels = ["DUPLICATE", "POSSIBLE_DUPLICATE", "NOT_DUPLICATE"];
const matrix = Object.fromEntries(
  labels.map((e) => [e, Object.fromEntries(labels.map((a) => [a, 0]))]),
);

let matchedBoth = 0;
let fpAutoMerge = 0;
let fnAutoMerge = 0;
let fnDupDetection = 0;
let tpHigh = 0;
let tpDupAny = 0;

for (const p of SYNTHETIC_PAIRS) {
  const res = evaluatePair(p.a, p.b);
  matrix[p.expected][res.decision]++;
  if (res.decision === p.expected && res.level === p.expectedTier) {
    matchedBoth++;
  }
  if (res.decision === "DUPLICATE" && p.expected !== "DUPLICATE") fpAutoMerge++;
  if (p.expected === "DUPLICATE" && res.decision !== "DUPLICATE") fnAutoMerge++;
  if (p.expected !== "NOT_DUPLICATE" && res.decision === "NOT_DUPLICATE") fnDupDetection++;
  if (res.decision === "DUPLICATE" && p.expected === "DUPLICATE") tpHigh++;
  if (p.expected !== "NOT_DUPLICATE" && res.decision !== "NOT_DUPLICATE") tpDupAny++;
}

const totalDupExpected = SYNTHETIC_PAIRS.filter((p) => p.expected === "DUPLICATE").length;
const totalPositiveExpected = SYNTHETIC_PAIRS.filter((p) => p.expected !== "NOT_DUPLICATE").length;

console.log(`Total pairs: ${SYNTHETIC_PAIRS.length}, Exact (decision+tier) matches: ${matchedBoth}/${SYNTHETIC_PAIRS.length}`);
console.log("Confusion Matrix (rows=expected, cols=actual):");
console.table(matrix);
console.log({
  autoMergePrecision: Number((tpHigh / Math.max(1, tpHigh + fpAutoMerge)).toFixed(4)),
  autoMergeRecall: Number((tpHigh / Math.max(1, totalDupExpected)).toFixed(4)),
  duplicateDetectionRecall: Number((tpDupAny / Math.max(1, totalPositiveExpected)).toFixed(4)),
  falsePositiveAutoMerges: fpAutoMerge,
  falseNegativesAutoMerge: fnAutoMerge,
  falseNegativesDuplicateDetection: fnDupDetection,
});

if (fpAutoMerge > 0 || fnAutoMerge > 0) {
  console.error("Evaluation assertions failed.");
  process.exitCode = 1;
}

export interface MatchableProperty {
  id?: string;
  transactionType?: string | null;
  propertyTypeCode?: string | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  addressLine?: string | null;
  areaSqm?: number | null;
  areaMeasurementType?: string | null;
  priceVnd?: number | null;
  title?: string | null;
  externalUrl?: string | null;
}

export interface MatchEvaluationResult {
  level: "HIGH" | "MEDIUM" | "LOW";
  decision: "DUPLICATE" | "POSSIBLE_DUPLICATE" | "NOT_DUPLICATE";
  score: number;
  signals: string[];
  reason?: string;
}

export const CANONICAL_PROPERTY_TYPES = new Set([
  "TOWNHOUSE",
  "VILLA",
  "APARTMENT",
  "SHOPHOUSE",
  "RESIDENTIAL_LAND",
  "PROJECT_LAND",
  "AGRICULTURAL_LAND",
  "OFFICE",
  "RETAIL_SPACE",
  "WAREHOUSE_FACTORY",
  "HOTEL_BOARDING",
  "OTHER",
]);

export const DISTRICT_ALIASES: Record<string, string> = {
  "q.7": "quan 7",
  q7: "quan 7",
  "q.2": "quan 2",
  q2: "quan 2",
};

export const HISTORICAL_PARENT_MAP: Record<string, string> = {
  "quan 2": "tp thu duc",
  "quan 9": "tp thu duc",
};

export const VALID_TX = new Set(["SALE", "RENT"]);
export const VALID_AREA_MEASUREMENT_TYPES = new Set([
  "LAND",
  "FLOOR",
  "GROSS",
  "NET",
]);

export const PROVINCE_ALIASES: Record<string, string> = {
  "tp.hcm": "tp hcm",
  "tp hcm": "tp hcm",
  "ho chi minh": "tp hcm",
  hcm: "tp hcm",
  "ha noi": "ha noi",
  hn: "ha noi",
};

export const VALID_PROVINCES = new Set(Object.values(PROVINCE_ALIASES));

function norm(s: unknown): string {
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

export function normProvince(s: unknown): string {
  const n = norm(s).replace(/\./g, "");
  return PROVINCE_ALIASES[n] ?? PROVINCE_ALIASES[norm(s)] ?? n;
}

export function normDistrict(s: unknown): string {
  const n = norm(s).replace(/\./g, "");
  return DISTRICT_ALIASES[n] ?? DISTRICT_ALIASES[norm(s)] ?? n;
}

function normalizeAreaMeasurementType(raw: unknown): {
  type: string;
  valid: boolean;
} {
  if (typeof raw !== "string") return { type: "UNKNOWN", valid: false };
  const upper = raw.trim().toUpperCase();
  if (VALID_AREA_MEASUREMENT_TYPES.has(upper)) {
    return { type: upper, valid: true };
  }
  return { type: "UNKNOWN", valid: false };
}

function normUrl(u: unknown): string {
  if (typeof u !== "string" || !u.trim()) return "";
  try {
    const parsed = new URL(u.trim());
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return "";
  }
}

function extractUnitToken(title: unknown): string | null {
  const m = norm(title).match(
    /\b([a-z]\d{1,2}\.\d{2}|t\d+-\d{2}\.\d{2}|p\.\d{3,4})\b/,
  );
  return m && m[1] ? m[1] : null;
}

function extractFloorOnly(title: unknown): string | null {
  const m = norm(title).match(/\b(?:lau|tang)\s*(\d+)\b/);
  return m && m[1] ? m[1] : null;
}

export interface ParsedAddress {
  houseNumber: string | null;
  street: string;
  ward: string | null;
  district: string | null;
  province: string | null;
  normalizedMain: string;
  unrecognizedSegments: string[];
  duplicateComponents: boolean;
  hasUnrecognized: boolean;
}

export function parseAddress(raw: unknown): ParsedAddress | null {
  const n = norm(raw);
  if (!n) return null;
  const parts = n
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  let main = "";
  let ward: string | null = null;
  let district: string | null = null;
  let province: string | null = null;
  const unrecognizedSegments: string[] = [];
  let duplicateComponents = false;

  for (const seg of parts) {
    const segNoDot = seg.replace(/\./g, "").replace(/\s+/g, " ").trim();
    if (PROVINCE_ALIASES[segNoDot] || PROVINCE_ALIASES[seg]) {
      const p = normProvince(seg);
      if (province && province !== p) duplicateComponents = true;
      province = p || null;
    } else if (/^(?:tinh|thanh pho)\s+/.test(segNoDot)) {
      const p = normProvince(segNoDot);
      if (province && province !== p) duplicateComponents = true;
      province = p || null;
    } else if (
      /^(?:q\.?\s*\d+|quan\s+|h\.?\s+|huyen\s+|tx\.?\s+|thi xa\s+|tp\.?\s*thu duc\b)/.test(
        seg,
      ) ||
      DISTRICT_ALIASES[segNoDot]
    ) {
      const d = normDistrict(seg);
      if (district && district !== d) duplicateComponents = true;
      district = d;
    } else if (
      /^(?:p\.?\s+|phuong\s+|x\.?\s+|xa\s+|tt\.?\s+|thi tran\s+)/.test(seg)
    ) {
      const w = seg
        .replace(
          /^(?:p\.?\s+|phuong\s+|x\.?\s+|xa\s+|tt\.?\s+|thi tran\s+)/,
          "",
        )
        .trim();
      if (ward && ward !== w) duplicateComponents = true;
      ward = w;
    } else if (
      !main &&
      /^\d+(?:\/\d+)*\s+/.test(
        seg.replace(/(^|\s)(?:d\.|duong)(?=\s|$)/g, "$1duong"),
      )
    ) {
      main = seg;
    } else if (!main && /^(?:d\.|duong)\s+/.test(seg)) {
      main = seg;
    } else {
      unrecognizedSegments.push(seg);
    }
  }

  if (!main) {
    return {
      houseNumber: null,
      street: "",
      ward,
      district,
      province,
      normalizedMain: "",
      unrecognizedSegments,
      duplicateComponents,
      hasUnrecognized: unrecognizedSegments.length > 0,
    };
  }

  const normalizedMain = main
    .replace(/(^|\s)(?:d\.|duong)(?=\s|$)/g, "$1duong")
    .replace(/\s+/g, " ")
    .trim();
  const numMatch = normalizedMain.match(/^(\d+(?:\/\d+)*)\s+(.+)$/);
  if (numMatch && numMatch[1] && numMatch[2]) {
    const street = numMatch[2].replace(/^duong\s+/, "").trim();
    return {
      houseNumber: numMatch[1],
      street,
      ward,
      district,
      province,
      normalizedMain,
      unrecognizedSegments,
      duplicateComponents,
      hasUnrecognized: unrecognizedSegments.length > 0,
    };
  }
  return {
    houseNumber: null,
    street: normalizedMain.replace(/^duong\s+/, "").trim(),
    ward,
    district,
    province,
    normalizedMain,
    unrecognizedSegments,
    duplicateComponents,
    hasUnrecognized: unrecognizedSegments.length > 0,
  };
}

export function classifyAddress(
  rawA: unknown,
  rawB: unknown,
): "EXACT" | "PARTIAL" | "CONFLICT" | "UNKNOWN" {
  const pa = parseAddress(rawA);
  const pb = parseAddress(rawB);
  if (!pa || !pb) return "UNKNOWN";
  if (pa.duplicateComponents || pb.duplicateComponents) return "CONFLICT";
  if (pa.province && pb.province && pa.province !== pb.province)
    return "CONFLICT";
  if (pa.ward && pb.ward && pa.ward !== pb.ward) return "CONFLICT";
  if (pa.district && pb.district && pa.district !== pb.district)
    return "CONFLICT";
  if (
    pa.unrecognizedSegments.length > 0 &&
    pb.unrecognizedSegments.length > 0 &&
    pa.unrecognizedSegments.join("|") !== pb.unrecognizedSegments.join("|")
  ) {
    return "CONFLICT";
  }
  if (pa.houseNumber && pb.houseNumber) {
    if (pa.houseNumber !== pb.houseNumber || pa.street !== pb.street)
      return "CONFLICT";
    if (pa.hasUnrecognized || pb.hasUnrecognized) return "PARTIAL";
    if ((pa.ward && !pb.ward) || (!pa.ward && pb.ward)) return "PARTIAL";
    return "EXACT";
  }
  if (pa.street && pb.street && pa.street !== pb.street) return "CONFLICT";
  return "PARTIAL";
}

export function evaluatePair(
  a: MatchableProperty,
  b: MatchableProperty,
): MatchEvaluationResult {
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) ||
    Array.isArray(b)
  ) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "Malformed record",
    };
  }

  const txA =
    typeof a.transactionType === "string" && VALID_TX.has(a.transactionType)
      ? a.transactionType
      : null;
  const txB =
    typeof b.transactionType === "string" && VALID_TX.has(b.transactionType)
      ? b.transactionType
      : null;
  if (txA && txB && txA !== txB) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "TransactionType conflict",
    };
  }

  const rawPtA =
    typeof a.propertyTypeCode === "string"
      ? a.propertyTypeCode.trim().toUpperCase()
      : "";
  const rawPtB =
    typeof b.propertyTypeCode === "string"
      ? b.propertyTypeCode.trim().toUpperCase()
      : "";
  const ptA = CANONICAL_PROPERTY_TYPES.has(rawPtA) ? rawPtA : null;
  const ptB = CANONICAL_PROPERTY_TYPES.has(rawPtB) ? rawPtB : null;
  if (ptA && ptB && ptA !== ptB) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "PropertyTypeCode conflict",
    };
  }

  let ambiguousFloor = false;
  if (ptA === "APARTMENT" && ptB === "APARTMENT") {
    const unitA = extractUnitToken(a.title);
    const unitB = extractUnitToken(b.title);
    if (unitA && unitB && unitA !== unitB) {
      return {
        level: "LOW",
        decision: "NOT_DUPLICATE",
        score: 0,
        signals: [],
        reason: "Apartment unit mismatch",
      };
    }
    if (!unitA && !unitB) {
      const fA = extractFloorOnly(a.title);
      const fB = extractFloorOnly(b.title);
      if (fA && fB && fA !== fB) ambiguousFloor = true;
    }
  }

  const pa = parseAddress(a.addressLine);
  const pb = parseAddress(b.addressLine);
  const provA = normProvince(a.province);
  const provB = normProvince(b.province);
  const embProvA = pa?.province || "";
  const embProvB = pb?.province || "";
  if (
    (provA && embProvA && provA !== embProvA) ||
    (provB && embProvB && provB !== embProvB)
  ) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "Structured vs embedded province conflict",
    };
  }
  if (provA && provB && provA !== provB) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "Province conflict",
    };
  }

  const distA = normDistrict(a.district);
  const distB = normDistrict(b.district);
  const embDistA = pa?.district || "";
  const embDistB = pb?.district || "";
  if (
    (distA && embDistA && distA !== embDistA) ||
    (distB && embDistB && distB !== embDistB)
  ) {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "Structured vs embedded district conflict",
    };
  }
  let historicalBoundaryMatch = false;
  if (distA && distB && distA !== distB) {
    if (
      HISTORICAL_PARENT_MAP[distA] === distB ||
      HISTORICAL_PARENT_MAP[distB] === distA
    ) {
      historicalBoundaryMatch = true;
    } else {
      return {
        level: "LOW",
        decision: "NOT_DUPLICATE",
        score: 0,
        signals: [],
        reason: "District conflict",
      };
    }
  }

  const addrStatus = classifyAddress(a.addressLine, b.addressLine);
  if (addrStatus === "CONFLICT") {
    return {
      level: "LOW",
      decision: "NOT_DUPLICATE",
      score: 0,
      signals: [],
      reason: "Address contradiction",
    };
  }

  const areaA =
    typeof a.areaSqm === "number" && Number.isFinite(a.areaSqm) && a.areaSqm > 0
      ? a.areaSqm
      : null;
  const areaB =
    typeof b.areaSqm === "number" && Number.isFinite(b.areaSqm) && b.areaSqm > 0
      ? b.areaSqm
      : null;
  const semA = normalizeAreaMeasurementType(a.areaMeasurementType);
  const semB = normalizeAreaMeasurementType(b.areaMeasurementType);
  const areaComparable = semA.valid && semB.valid && semA.type === semB.type;
  let areaMatch = false;
  let areaPenalty = 0;
  if (areaA && areaB && areaComparable) {
    const diff = Math.abs(areaA - areaB) / Math.max(areaA, areaB);
    if (diff <= 0.03) areaMatch = true;
    else if (diff > 0.15) areaPenalty = -25;
  }

  let score = areaPenalty;
  const signals: string[] = [];

  const urlA = normUrl(a.externalUrl);
  const urlB = normUrl(b.externalUrl);
  if (urlA && urlB && urlA === urlB) {
    score += 35;
    signals.push("exact_url");
  }

  if (addrStatus === "EXACT") {
    score += 45;
    signals.push("exact_address");
  } else if (addrStatus === "PARTIAL") {
    score += 30;
    signals.push("partial_address");
  }
  if (distA && distB && distA === distB) {
    score += 15;
    signals.push("same_district");
  }

  if (areaMatch) {
    score += 25;
    signals.push("area_match");
  }

  const priceA =
    typeof a.priceVnd === "number" &&
    Number.isFinite(a.priceVnd) &&
    a.priceVnd > 0
      ? a.priceVnd
      : null;
  const priceB =
    typeof b.priceVnd === "number" &&
    Number.isFinite(b.priceVnd) &&
    b.priceVnd > 0
      ? b.priceVnd
      : null;
  if (priceA && priceB) {
    const diff = Math.abs(priceA - priceB) / Math.max(priceA, priceB);
    if (diff <= 0.1) {
      score += 15;
      signals.push("price_near");
    }
  }

  const tokensA = new Set(
    norm(a.title)
      .split(" ")
      .filter((t) => t.length > 1),
  );
  const tokensB = new Set(
    norm(b.title)
      .split(" ")
      .filter((t) => t.length > 1),
  );
  const inter = [...tokensA].filter((t) => tokensB.has(t)).length;
  const jaccard = inter / Math.max(1, new Set([...tokensA, ...tokensB]).size);
  if (jaccard >= 0.4) {
    score += 15;
    signals.push("title_overlap");
  }

  const hasIndependentIdentity =
    Boolean(txA && txB && txA === txB) &&
    Boolean(ptA && ptB && ptA === ptB) &&
    Boolean(provA && provB && provA === provB && VALID_PROVINCES.has(provA)) &&
    Boolean(distA && distB && !historicalBoundaryMatch) &&
    addrStatus === "EXACT" &&
    !pa?.hasUnrecognized &&
    !pb?.hasUnrecognized &&
    !pa?.duplicateComponents &&
    !pb?.duplicateComponents &&
    areaComparable &&
    areaMatch;

  if (!ambiguousFloor && score >= 80 && hasIndependentIdentity) {
    return { level: "HIGH", decision: "DUPLICATE", score, signals };
  }
  if (score >= 45) {
    return { level: "MEDIUM", decision: "POSSIBLE_DUPLICATE", score, signals };
  }
  return { level: "LOW", decision: "NOT_DUPLICATE", score, signals };
}

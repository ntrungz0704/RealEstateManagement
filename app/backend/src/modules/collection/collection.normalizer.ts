import type { RawExtractedListing } from "./adapter.interface.js";

export interface NormalizedCollectedProperty {
  title: string | null;
  transactionType: "SALE" | "RENT" | null;
  propertyTypeCode: string | null;
  priceVnd: number | null;
  areaSqm: number | null;
  province: string | null;
  district: string | null;
  ward: string | null;
  street: string | null;
  fullAddress: string | null;
  notes: string | null;
  contactName: string | null;
  contactPhone: string | null;
  sourceUrl: string;
  sourceListingId: string | null;
  imageUrls: string[];
}

export function parseVietnamesePriceToVnd(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  const tyMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:tỷ|ty)\b/);
  if (tyMatch?.[1]) {
    const num = Number(tyMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num * 1_000_000_000);
    }
  }

  const trieuMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu)\b/);
  if (trieuMatch?.[1]) {
    const num = Number(trieuMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num * 1_000_000);
    }
  }

  // Explicit VND numeric (e.g. JSON-LD "5500000000 VND")
  const vndMatch = cleaned.match(/^(\d+(?:[.,]\d{3})*)\s*(?:vnd|đ|đồng)?$/);
  if (vndMatch?.[1]) {
    const digits = vndMatch[1].replace(/[.,]/g, "");
    const num = Number(digits);
    if (Number.isSafeInteger(num) && num >= 100_000) {
      return num;
    }
  }

  return null;
}

export function parseAreaSqm(raw: string | null): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/(\d+(?:[.,]\d+)?)/);
  if (!match?.[1]) return null;
  const num = Number(match[1].replace(",", "."));
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) return null;
  return Number(num.toFixed(2));
}

export function normalizeExtractedListing(
  extracted: RawExtractedListing,
): NormalizedCollectedProperty {
  const txRaw = extracted.transactionTypeRaw.value?.toUpperCase();
  const transactionType: "SALE" | "RENT" | null =
    txRaw === "SALE" || txRaw === "RENT" ? txRaw : null;

  return {
    title: extracted.title.value?.trim() || null,
    transactionType,
    propertyTypeCode: extracted.propertyTypeRaw.value?.trim() || null,
    priceVnd: parseVietnamesePriceToVnd(extracted.priceRaw.value),
    areaSqm: parseAreaSqm(extracted.areaRaw.value),
    province: extracted.provinceRaw.value?.trim() || null,
    district: extracted.districtRaw.value?.trim() || null,
    ward: extracted.wardRaw.value?.trim() || null,
    street: extracted.streetRaw.value?.trim() || null,
    fullAddress: extracted.addressRaw.value?.trim() || null,
    notes: extracted.description.value?.trim() || null,
    contactName: extracted.contactNameRaw.value?.trim() || null,
    contactPhone: extracted.contactPhoneRaw.value?.trim() || null,
    sourceUrl: extracted.sourceUrl,
    sourceListingId: extracted.sourceListingId.value?.trim() || null,
    imageUrls: extracted.imageUrls,
  };
}

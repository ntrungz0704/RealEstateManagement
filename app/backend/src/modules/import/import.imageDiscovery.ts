import { normalizeExternalImageUrl } from "../property/propertyImage.service.js";

export const MAX_IMAGE_URLS_PER_PROPERTY = 10;
export const MAX_IMAGE_URL_LENGTH = 2048;

export interface ParsedImportImageUrls {
  validUrls: string[];
  invalidCount: number;
  duplicateCount: number;
  truncatedCount: number;
}

/**
 * Parses an explicit Excel/CSV image URL column (delimited by |, ;, comma, or newline).
 * Enforces HTTPS-only, strips tracking params, rejects private/SSRF hosts, deduplicates,
 * and bounds output to MAX_IMAGE_URLS_PER_PROPERTY (10).
 * Never fetches external images during parsing.
 */
export function parseImportImageUrls(
  rawValue: string | null | undefined,
  maxPerProperty: number = MAX_IMAGE_URLS_PER_PROPERTY,
): ParsedImportImageUrls {
  if (!rawValue || !rawValue.trim()) {
    return { validUrls: [], invalidCount: 0, duplicateCount: 0, truncatedCount: 0 };
  }

  const tokens = rawValue
    .split(/[|;,\r\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const validUrls: string[] = [];
  let invalidCount = 0;
  let duplicateCount = 0;
  let truncatedCount = 0;

  for (const token of tokens) {
    if (token.length > MAX_IMAGE_URL_LENGTH) {
      invalidCount++;
      continue;
    }
    const normalized = normalizeExternalImageUrl(token);
    if (!normalized) {
      invalidCount++;
      continue;
    }
    if (seen.has(normalized)) {
      duplicateCount++;
      continue;
    }
    if (validUrls.length >= maxPerProperty) {
      truncatedCount++;
      continue;
    }
    seen.add(normalized);
    validUrls.push(normalized);
  }

  return { validUrls, invalidCount, duplicateCount, truncatedCount };
}

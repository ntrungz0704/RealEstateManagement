/**
 * Vietnamese text normalization and controlled synonym expansion
 * for accent-insensitive, multi-word property search.
 */

export const CONTROLLED_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["chung cu", "can ho"],
  ["nha rieng", "nha o rieng le"],
  ["hem", "ngo"],
];

export function normalizeVietnameseText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}./-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function expandQueryWithSynonyms(normalizedQuery: string): string[] {
  const variants = new Set<string>([normalizedQuery]);
  for (const group of CONTROLLED_SYNONYM_GROUPS) {
    for (const term of group) {
      if (normalizedQuery.includes(term)) {
        for (const alt of group) {
          if (alt !== term) {
            variants.add(normalizedQuery.replace(term, alt));
          }
        }
      }
    }
  }
  return Array.from(variants);
}

/**
 * Checks whether all tokens of at least one synonym-expanded query variant
 * appear in the normalized searchable document text.
 */
export function matchesVietnameseQuery(
  searchableParts: Array<string | null | undefined>,
  rawQuery: string,
): boolean {
  const normalizedQuery = normalizeVietnameseText(rawQuery);
  if (!normalizedQuery) return true;

  const haystack = normalizeVietnameseText(
    searchableParts.filter(Boolean).join(" "),
  );
  if (!haystack) return false;

  const variants = expandQueryWithSynonyms(normalizedQuery);
  return variants.some((variant) => {
    const tokens = variant.split(" ").filter(Boolean);
    return tokens.every((token) => haystack.includes(token));
  });
}

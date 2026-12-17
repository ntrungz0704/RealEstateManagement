/**
 * Canonical Unicode-aware normalization for PropertySource names.
 *
 * 1. Trim leading and trailing whitespace.
 * 2. Normalize Unicode to NFC.
 * 3. Convert to lowercase using Vietnamese locale (`toLocaleLowerCase("vi")`).
 * 4. Normalize to NFC again after case conversion.
 *
 * Preserves Vietnamese diacritics and internal spaces.
 */
export function normalizeSourceName(name: string): string {
  return name.trim().normalize("NFC").toLocaleLowerCase("vi").normalize("NFC");
}

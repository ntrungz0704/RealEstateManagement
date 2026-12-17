/**
 * Normalizes Vietnamese text for rule-based matching while preserving diacritics.
 */
export function normalizeVietnameseText(input: string): string {
  return input
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .replace(/(?<!\d)[.,]|[.,](?!\d)|[;!?()[\]{}"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strips Vietnamese diacritics (for accent-insensitive alias fallback matching).
 */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFC");
}

/**
 * Parses a Vietnamese numeric string supporting both `.` and `,` decimals.
 */
export function parseVietnameseNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

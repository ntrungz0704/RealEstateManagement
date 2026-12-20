/**
 * Builds a contiguous, duplicate-free pagination range with a sliding window
 * around `current` (up to `siblingCount` pages on each side), always preserving
 * page 1 and `total` with ellipsis only when gaps exist.
 */
export function buildPaginationRange(
  current: number,
  total: number,
  siblingCount = 3,
): Array<number | "..."> {
  if (total <= 0) return [];
  const safeCurrent = Math.min(Math.max(1, current), total);

  if (total <= siblingCount * 2 + 3) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const left = Math.max(2, safeCurrent - siblingCount);
  const right = Math.min(total - 1, safeCurrent + siblingCount);

  const pages: Array<number | "..."> = [1];

  if (left > 2) {
    pages.push("...");
  } else {
    for (let p = 2; p < left; p += 1) {
      pages.push(p);
    }
  }

  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }

  if (right < total - 1) {
    pages.push("...");
  } else {
    for (let p = right + 1; p < total; p += 1) {
      pages.push(p);
    }
  }

  if (total > 1) {
    pages.push(total);
  }

  return pages;
}

import { describe, expect, it } from "vitest";
import { buildPaginationRange } from "../src/modules/property/pagination";

describe("Phase 2 — Contiguous Window Pagination Algorithm", () => {
  it("renders contiguous neighbors around current page with first, last, and ellipsis", () => {
    expect(buildPaginationRange(1, 466, 4)).toEqual([
      1,
      2,
      3,
      4,
      5,
      "...",
      466,
    ]);
    expect(buildPaginationRange(2, 466, 4)).toEqual([
      1,
      2,
      3,
      4,
      5,
      6,
      "...",
      466,
    ]);
    expect(buildPaginationRange(5, 466, 4)).toEqual([
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      "...",
      466,
    ]);
    expect(buildPaginationRange(100, 466, 4)).toEqual([
      1,
      "...",
      96,
      97,
      98,
      99,
      100,
      101,
      102,
      103,
      104,
      "...",
      466,
    ]);
    expect(buildPaginationRange(465, 466, 4)).toEqual([
      1,
      "...",
      461,
      462,
      463,
      464,
      465,
      466,
    ]);
    expect(buildPaginationRange(466, 466, 4)).toEqual([
      1,
      "...",
      462,
      463,
      464,
      465,
      466,
    ]);
  });

  it("never produces duplicate or out-of-bounds page numbers", () => {
    for (const total of [0, 1, 3, 7, 12, 466]) {
      for (const cur of [1, Math.ceil(total / 2), total]) {
        const range = buildPaginationRange(cur, total, 4);
        const nums = range.filter((x): x is number => typeof x === "number");
        expect(new Set(nums).size).toBe(nums.length);
        for (const n of nums) {
          expect(n).toBeGreaterThanOrEqual(1);
          expect(n).toBeLessThanOrEqual(total);
        }
      }
    }
  });
});

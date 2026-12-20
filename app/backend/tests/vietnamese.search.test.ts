import { describe, expect, it } from "vitest";
import {
  expandQueryWithSynonyms,
  matchesVietnameseQuery,
  normalizeVietnameseText,
} from "../src/modules/property/vietnameseSearch.js";

describe("Phase 1 — Vietnamese Property Search Normalization & Synonyms", () => {
  it("normalizes Vietnamese accents, đ/Đ, case, and whitespace", () => {
    expect(normalizeVietnameseText("Nhà Phố 64A Út Tịch, Thủ Đức")).toBe(
      "nha pho 64a ut tich thu duc",
    );
    expect(normalizeVietnameseText("Đường Cộng Hòa")).toBe("duong cong hoa");
    expect(normalizeVietnameseText("  BDS-0001  ")).toBe("bds-0001");
  });

  it("matches accent-insensitive, multi-word, property code, and controlled synonyms", () => {
    const sample = [
      "BDS-5585",
      "64A Út Tịch",
      "Tân Sơn Nhất",
      "TP Hồ Chí Minh",
      "Nhà phố 5 tầng hẻm xe hơi",
    ];
    expect(matchesVietnameseQuery(sample, "64a ut tich")).toBe(true);
    expect(matchesVietnameseQuery(sample, "NHA PHO tan son nhat")).toBe(true);
    expect(matchesVietnameseQuery(sample, "BDS-5585")).toBe(true);
    expect(matchesVietnameseQuery(sample, "ngo xe hoi")).toBe(true); // hẻm <-> ngõ
    expect(matchesVietnameseQuery(sample, "biet thu quan 2")).toBe(false);

    const apt = ["Căn hộ 2 phòng ngủ The Global City"];
    expect(matchesVietnameseQuery(apt, "chung cu the global city")).toBe(true); // chung cư <-> căn hộ
    expect(expandQueryWithSynonyms("chung cu 2pn")).toContain("can ho 2pn");
  });

  it("handles SQL-injection-like input safely without throwing", () => {
    expect(
      matchesVietnameseQuery(["Nhà phố mẫu"], "'; DROP TABLE properties; --"),
    ).toBe(false);
  });
});

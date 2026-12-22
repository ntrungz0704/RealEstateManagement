import { describe, expect, it } from "vitest";
import {
  extractFolderLocation,
  extractFolderLocationToken,
} from "../src/modules/shortlist/ShortlistPage";

describe("Shortlist Folder Location & Customer Name Separation", () => {
  it("extracts only 'Tân Bình' (token + displayLabel) from 'tân bình anh trung' and 'Tân Bình Trung'", () => {
    expect(extractFolderLocation("tân bình anh trung")).toEqual({
      token: "tan binh",
      displayLabel: "Tân Bình",
    });
    expect(extractFolderLocation("Tân Bình Trung")).toEqual({
      token: "tan binh",
      displayLabel: "Tân Bình",
    });
    expect(extractFolderLocationToken("Quận Tân Bình - anh Trung")).toBe("tan binh");
    expect(extractFolderLocationToken("Tân Bình")).toBe("tan binh");
  });

  it("recognizes full HCMC districts, shorthand, and merged wards cleanly without customer names", () => {
    expect(extractFolderLocation("Q7 chị Hoa")).toEqual({
      token: "quan 7",
      displayLabel: "Quận 7",
    });
    expect(extractFolderLocation("Bình Thạnh - khách Minh")).toEqual({
      token: "binh thanh",
      displayLabel: "Bình Thạnh",
    });
    expect(extractFolderLocation("Tân Sơn Hòa anh Trung")).toEqual({
      token: "tan son hoa",
      displayLabel: "Tân Sơn Hòa",
    });
    expect(extractFolderLocation("Bảy Hiền chị Lan")).toEqual({
      token: "bay hien",
      displayLabel: "Bảy Hiền",
    });
    expect(extractFolderLocation("Bình Trị Đông anh Nam")).toEqual({
      token: "binh tri dong",
      displayLabel: "Bình Trị Đông",
    });
    expect(extractFolderLocation("Thủ Đức khách VIP")).toEqual({
      token: "thu duc",
      displayLabel: "Thủ Đức",
    });
    expect(extractFolderLocation("Tân Sơn anh Hùng")).toEqual({
      token: "tan son",
      displayLabel: "Tân Sơn",
    });
    expect(extractFolderLocation("Tây Thạnh chị Mai")).toEqual({
      token: "tay thanh",
      displayLabel: "Tây Thạnh",
    });
  });

  it("returns null when folder contains only a customer name and no location", () => {
    expect(extractFolderLocationToken("anh trung")).toBeNull();
    expect(extractFolderLocationToken("chị Hoa")).toBeNull();
    expect(extractFolderLocationToken("ALL")).toBeNull();
  });
});

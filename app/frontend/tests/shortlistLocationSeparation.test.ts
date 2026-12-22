import { describe, expect, it } from "vitest";
import { extractFolderLocationToken } from "../src/modules/shortlist/ShortlistPage";

describe("Shortlist Folder Location & Customer Name Separation", () => {
  it("extracts 'tan binh' from 'tân bình anh trung' and 'Tân Bình Trung' without combining customer name", () => {
    expect(extractFolderLocationToken("tân bình anh trung")).toBe("tan binh");
    expect(extractFolderLocationToken("Tân Bình Trung")).toBe("tan binh");
    expect(extractFolderLocationToken("Quận Tân Bình - anh Trung")).toBe("tan binh");
    expect(extractFolderLocationToken("Tân Bình")).toBe("tan binh");
  });

  it("extracts district shorthand and other Vietnamese locations cleanly", () => {
    expect(extractFolderLocationToken("Q7 chị Hoa")).toBe("quan 7");
    expect(extractFolderLocationToken("Bình Thạnh - khách Minh")).toBe("binh thanh");
    expect(extractFolderLocationToken("Thảo Điền anh Trung")).toBe("thao dien");
  });

  it("returns null when folder contains only a customer name and no location", () => {
    expect(extractFolderLocationToken("anh trung")).toBeNull();
    expect(extractFolderLocationToken("chị Hoa")).toBeNull();
    expect(extractFolderLocationToken("ALL")).toBeNull();
  });
});

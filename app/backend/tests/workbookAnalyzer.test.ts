import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { analyzeWorkbook } from "../src/modules/import/workbook.analyzer.js";

describe("WP-EXCEL-02A — Workbook Structure Analyzer", () => {
  it("analyzes multi-sheet XLSX with hidden sheet, row-3 headers, duplicate/blank headers, merged cells, formulas, and hyperlinks", async () => {
    const wb = new ExcelJS.Workbook();

    // Sheet 1: Visible, banner in row 1 (merged), blank row 2, headers in row 3
    const ws1 = wb.addWorksheet("DanhSachBDS");
    ws1.getCell("A1").value = "BÁO CÁO NGUỒN HÀNG THÁNG 12";
    ws1.mergeCells("A1:E1");
    ws1.addRow([]); // row 2 blank
    ws1.addRow(["Tiêu đề", "Giá bán", "Giá bán", "", "Link ảnh"]); // row 3: duplicate & blank header
    ws1.addRow([
      "Nhà phố Tân Bình",
      "10.5 tỷ",
      { formula: "10500000000", result: 10500000000 },
      "Ghi chú phụ",
      { text: "Xem ảnh", hyperlink: "https://cdn.example.com/a.jpg" },
    ]);

    // Sheet 2: Hidden sheet
    const ws2 = wb.addWorksheet("MetaHidden", { state: "hidden" });
    ws2.addRow(["Key", "Value"]);
    ws2.addRow(["Version", "1.0"]);

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const profile = await analyzeWorkbook("complex-export.xlsx", buf);

    expect(profile.fileType).toBe("XLSX");
    expect(profile.sheets).toHaveLength(2);

    const s1 = profile.sheets[0]!;
    expect(s1.name).toBe("DanhSachBDS");
    expect(s1.state).toBe("visible");
    expect(s1.detectedHeaderRow).toBe(3);
    expect(s1.mergedCellRanges).toContain("A1:E1");
    expect(s1.columns.map((c) => c.disambiguatedHeader)).toEqual([
      "Tiêu đề",
      "Giá bán",
      "Giá bán (2)",
      "__col_4",
      "Link ảnh",
    ]);
    expect(s1.columns[1]!.inferredType).toBe("CURRENCY_VN");
    expect(s1.columns[2]!.formulaCount).toBe(1);
    expect(s1.columns[4]!.hyperlinkCount).toBe(1);
    expect(s1.columns[4]!.suggestedTarget).toBe("imageUrls");

    const s2 = profile.sheets[1]!;
    expect(s2.name).toBe("MetaHidden");
    expect(s2.state).toBe("hidden");
  });

  it("detects Thiên Khôi 29-column preset in CSV analysis without crashing", async () => {
    const csv = [
      "Mã nguồn Thiên Khôi,Tiêu đề,Giá chào,Diện tích đất",
      "TK-001,Nhà phố Quận 1,12 tỷ,80 m2",
    ].join("\n");

    const profile = await analyzeWorkbook(
      "thienkhoi.csv",
      Buffer.from(csv, "utf8"),
    );
    expect(profile.fileType).toBe("CSV");
    expect(profile.sheets[0]!.matchedPresetId).toBe("thienkhoi-29col-v1");
    expect(profile.sheets[0]!.columns[2]!.inferredType).toBe("CURRENCY_VN");
    expect(profile.sheets[0]!.columns[3]!.inferredType).toBe("AREA_SQM");
  });
});

import ExcelJS from "exceljs";
import { describe, it, expect } from "vitest";
import { NhaTotAdapter } from "../src/modules/collection/nhatot.adapter.js";
import { buildScanExportWorkbook } from "../src/modules/collection/scanExport.service.js";
import {
  parseImportFile,
  suggestColumnMappings,
} from "../src/modules/import/import.parser.js";

describe("WP-WEB-01B — Nhà Tốt Adapter & 4-Sheet XLSX Round-Trip", () => {
  const adapter = new NhaTotAdapter();

  it("detects valid Nhà Tốt HTTPS domains and rejects deceptive lookalikes / non-HTTPS", () => {
    expect(adapter.canHandle(new URL("https://www.nhatot.com/mua-ban-nha-dat-quan-tan-binh-tp-ho-chi-minh/123456789.htm"))).toBe(true);
    expect(adapter.canHandle(new URL("https://nhatot.com/123456789.htm"))).toBe(true);
    expect(adapter.canHandle(new URL("https://nha.chotot.com/123456789.htm"))).toBe(true);

    // Must reject non-HTTPS and lookalike domains
    expect(adapter.canHandle(new URL("http://www.nhatot.com/123.htm"))).toBe(false);
    expect(adapter.canHandle(new URL("https://nhatot.com.evil.com/123.htm"))).toBe(false);
    expect(adapter.canHandle(new URL("https://fake-nhatot.com/123.htm"))).toBe(false);
    expect(adapter.canHandle(new URL("https://batdongsan.com.vn/123"))).toBe(false);
  });

  it("extracts structured __NEXT_DATA__ fields and filters/deduplicates listing images", () => {
    const html = `<!doctype html><html><head><title>Nhà phố Tân Bình</title></head><body>
      <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
        props: {
          pageProps: {
            initialState: {
              adView: {
                adInfo: {
                  ad: {
                    list_id: 118899001,
                    subject: "Bán nhà phố 5 tầng Út Tịch Tân Sơn Nhất",
                    body: "Nhà 65m2 kết cấu 5 tầng, sổ đỏ theo hồ sơ.",
                    price_string: "10,5 tỷ",
                    size: 65,
                    type: "s",
                    category_name: "Nhà ở",
                    region_name: "Tp Hồ Chí Minh",
                    area_name: "Quận Tân Bình",
                    ward_name: "Phường 4",
                    street_name: "Út Tịch",
                    address: "64A Út Tịch, Phường 4, Tân Bình, TP.HCM",
                    account_name: "Nguyễn Văn Môi Giới",
                    images: [
                      "https://cdn.chotot.com/img1.jpg?utm_source=web",
                      "https://cdn.chotot.com/img1.jpg?fbclid=123",
                      "https://cdn.chotot.com/img2.jpg",
                      "https://static.chotot.com/logo.png",
                      "http://insecure.chotot.com/img3.jpg",
                    ],
                  },
                },
              },
            },
          },
        },
      })}</script>
    </body></html>`;

    const url = new URL("https://www.nhatot.com/mua-ban-nha-dat/118899001.htm");
    const extracted = adapter.extract(html, url);

    expect(extracted.adapterId).toBe("nhatot-v1");
    expect(extracted.sourceListingId.value).toBe("118899001");
    expect(extracted.title.value).toBe("Bán nhà phố 5 tầng Út Tịch Tân Sơn Nhất");
    expect(extracted.priceRaw.value).toBe("10,5 tỷ");
    expect(extracted.areaRaw.value).toBe("65");
    expect(extracted.transactionTypeRaw.value).toBe("Bán");
    expect(extracted.provinceRaw.value).toBe("Tp Hồ Chí Minh");
    expect(extracted.contactPhoneRaw.value).toBeNull(); // Never bypass masked phones
    expect(extracted.imageUrls).toEqual([
      "https://cdn.chotot.com/img1.jpg",
      "https://cdn.chotot.com/img2.jpg",
    ]);
  });

  it("exports a 4-sheet XLSX workbook that round-trips cleanly through Import Wizard parser & column mapper", async () => {
    const buf = await buildScanExportWorkbook({
      sourceUrl: "https://www.nhatot.com/mua-ban-nha-dat/118899001.htm",
      sourceWebsite: "nhatot.com",
      sourceListingId: "118899001",
      adapterName: "Nhà Tốt (nhatot.com)",
      title: "Bán nhà phố 5 tầng Út Tịch Tân Sơn Nhất",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 10_500_000_000,
      areaSqm: 65,
      province: "TP. Hồ Chí Minh",
      district: "Tân Bình",
      ward: "Phường 4",
      fullAddress: "64A Út Tịch, Phường 4, Tân Bình, TP.HCM",
      notes: "Sổ đỏ theo hồ sơ nguồn",
      imageUrls: [
        "https://cdn.chotot.com/img1.jpg",
        "https://cdn.chotot.com/img2.jpg",
      ],
    });

    // Verify 4 sheets exist
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Properties",
      "Images",
      "Source Evidence",
      "Import Instructions",
    ]);

    // Round-trip through Import Wizard parser
    const parsed = await parseImportFile("RealEstate_Scan_2026-12-22.xlsx", buf);
    expect(parsed.rows.length).toBe(1);
    const mappings = suggestColumnMappings(parsed.headers);
    expect(mappings["Tiêu đề"]).toBe("title");
    expect(mappings["Giá bán"]).toBe("priceVnd");
    expect(mappings["Diện tích"]).toBe("areaSqm");
    expect(mappings["Link nguồn"]).toBe("externalUrl");
    expect(mappings["Link ảnh"]).toBe("imageUrls");
    expect(parsed.rows[0]?.raw["Link ảnh"]).toBe(
      "https://cdn.chotot.com/img1.jpg | https://cdn.chotot.com/img2.jpg",
    );
  });
});

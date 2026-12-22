import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  properties,
  propertyImages,
  propertySources,
  sourceRecords,
} from "../src/core/db/schema.js";
import { NhaTotAdapter } from "../src/modules/collection/nhatot.adapter.js";
import { buildScanExportWorkbook } from "../src/modules/collection/scanExport.service.js";
import {
  parseImportFile,
  suggestColumnMappings,
} from "../src/modules/import/import.parser.js";
import { ImportService } from "../src/modules/import/import.service.js";
import { PropertyService } from "../src/modules/property/property.service.js";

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

  it("never fabricates SALE/TOWNHOUSE defaults, validates numeric fields, preserves rawExtracted, and writes real Source Evidence", async () => {
    const buf = await buildScanExportWorkbook({
      sourceUrl: "https://www.nhatot.com/mua-ban-nha-dat/999001.htm",
      sourceListingId: "999001",
      title: "Tin chưa rõ loại giao dịch và loại hình",
      transactionType: "UNKNOWN_TX",
      propertyTypeCode: null,
      priceVnd: -500,
      areaSqm: "abc",
      rawExtracted: {
        priceText: "Thỏa thuận",
        areaText: "Chưa rõ",
      },
      evidence: [
        {
          field: "title",
          value: "Tin chưa rõ loại giao dịch và loại hình",
          method: "__NEXT_DATA__",
          sourceLocation: "props.pageProps.initialState.adView.adInfo.ad.subject",
        },
        {
          field: "priceRaw",
          value: "Thỏa thuận",
          method: "__NEXT_DATA__",
          sourceLocation: "props.pageProps.initialState.adView.adInfo.ad.price_string",
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);

    const wsProps = wb.getWorksheet("Properties")!;
    const headers = wsProps.getRow(1).values as unknown[];
    const row2 = wsProps.getRow(2).values as unknown[];
    const getCell = (name: string) => row2[headers.indexOf(name)];

    expect(getCell("Loại giao dịch")).toBe("");
    expect(getCell("Loại hình")).toBe("");
    expect(getCell("Giá bán")).toBe("");
    expect(getCell("Diện tích")).toBe("");
    expect(getCell("Giá gốc trích xuất")).toBe("Thỏa thuận");
    expect(getCell("Diện tích gốc trích xuất")).toBe("Chưa rõ");
    const warningText = String(getCell("Cảnh báo dữ liệu") ?? "");
    expect(warningText).toContain("Loại giao dịch không hợp lệ");
    expect(warningText).toContain("Thiếu loại hình BĐS");
    expect(warningText).toContain("Giá bán (VND) không hợp lệ");
    expect(warningText).toContain("Diện tích (m²) không hợp lệ");

    // Source Evidence sheet must contain exact real evidence rows
    const wsEv = wb.getWorksheet("Source Evidence")!;
    expect(wsEv.rowCount).toBe(3); // 1 header + 2 evidence rows
    expect(wsEv.getRow(2).getCell(2).value).toBe("title");
    expect(wsEv.getRow(2).getCell(4).value).toBe("__NEXT_DATA__");
    expect(wsEv.getRow(3).getCell(2).value).toBe("priceRaw");
    expect(wsEv.getRow(3).getCell(3).value).toBe("Thỏa thuận");
  });

  it("completes full ImportService round-trip on isolated SQLite with fail-closed images, idempotency, and no overwrite of user edits", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-web01b-rt-"));
    const dbPath = path.join(tmpDir, "roundtrip.sqlite");
    const env = {
      ...loadEnv(),
      NODE_ENV: "test" as const,
      DATABASE_PATH: dbPath,
    };
    const built = await buildApp({ env, logger: false });

    try {
      const db = built.dbConn.db;
      const sourceId = randomUUID();
      const now = new Date().toISOString();
      await db.insert(propertySources).values({
        id: sourceId,
        name: "Nhà Tốt Export Source",
        normalizedName: "nha tot export source",
        sourceType: "EXCEL_IMPORT",
        trustScore: 4,
        isActive: true,
        notes: "",
        createdAt: now,
        updatedAt: now,
      });

      const propSvc = new PropertyService(db);
      const importSvc = new ImportService(db, propSvc, {
        async evaluate(candidate) {
          const existing = await db
            .select()
            .from(sourceRecords)
            .where(eq(sourceRecords.externalUrl, candidate.externalUrl ?? ""));
          if (existing.length > 0) {
            return {
              decision: "EXACT_DUPLICATE",
              matchedPropertyId: existing[0]!.propertyId,
              matchedSourceRecordId: existing[0]!.id,
            };
          }
          return { decision: "NEW" };
        },
      });

      const buf = await buildScanExportWorkbook({
        sourceUrl: "https://www.nhatot.com/mua-ban-nha-dat/777888.htm",
        sourceWebsite: "nhatot.com",
        sourceListingId: "777888",
        adapterName: "Nhà Tốt (nhatot.com)",
        title: "Nhà phố 5 tầng Út Tịch Round-Trip",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_500_000_000,
        areaSqm: 65,
        province: "TP. Hồ Chí Minh",
        district: "Tân Bình",
        ward: "Phường 4",
        fullAddress: "64A Út Tịch, Phường 4, Tân Bình, TP.HCM",
        imageUrls: [
          "https://cdn.chotot.com/rt-img-1.jpg",
          "https://cdn.chotot.com/rt-img-2.jpg",
        ],
      });

      const parsed = await parseImportFile("RealEstate_Scan_2026-12-22.xlsx", buf);
      const mappings = suggestColumnMappings(parsed.headers);

      // 1. First import
      const res1 = await importSvc.executeImport(parsed, sourceId, mappings);
      expect(res1.status).toBe("SUCCESS");
      expect(res1.successCount).toBe(1);
      expect(res1.createdPropertyIds).toHaveLength(1);

      const createdPropId = res1.createdPropertyIds[0]!;
      const [createdProp] = await db
        .select()
        .from(properties)
        .where(eq(properties.id, createdPropId));
      expect(createdProp?.title).toBe("Nhà phố 5 tầng Út Tịch Round-Trip");

      const allRecords = await db
        .select()
        .from(sourceRecords)
        .where(eq(sourceRecords.propertyId, createdPropId));
      expect(allRecords.length).toBe(1);

      const imgs = await db
        .select()
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, createdPropId));
      expect(imgs.length).toBe(2);
      for (const img of imgs) {
        expect(img.authorizationStatus).toBe("PERMISSION_REQUIRED");
        expect(img.displayPermission).toBe("PERMISSION_REQUIRED");
        expect(img.cachePermission).toBe("PERMISSION_REQUIRED");
        expect(img.retentionPermission).toBe("NOT_ALLOWED");
        expect(img.commercialReusePermission).toBe("NOT_ALLOWED");
      }

      // 2. Simulate user edit on property title, then re-import (idempotency & no overwrite)
      await db
        .update(properties)
        .set({ title: "Tiêu đề đã được môi giới chỉnh tay" })
        .where(eq(properties.id, createdPropId));

      const res2 = await importSvc.executeImport(parsed, sourceId, mappings);
      expect(res2.createdPropertyIds).toHaveLength(0);

      const [afterReimport] = await db
        .select()
        .from(properties)
        .where(eq(properties.id, createdPropId));
      expect(afterReimport!.title).toBe("Tiêu đề đã được môi giới chỉnh tay");

      // 3. Import a row with NO image URLs -> zero fake image records created
      const bufNoImg = await buildScanExportWorkbook({
        sourceUrl: "https://www.nhatot.com/mua-ban-nha-dat/777889.htm",
        title: "Căn hộ không có ảnh nguồn",
        transactionType: "SALE",
        propertyTypeCode: "APARTMENT",
        priceVnd: 3_200_000_000,
        areaSqm: 58,
        imageUrls: [],
      });
      const parsedNoImg = await parseImportFile("RealEstate_Scan_NoImg.xlsx", bufNoImg);
      const resNoImg = await importSvc.executeImport(
        parsedNoImg,
        sourceId,
        suggestColumnMappings(parsedNoImg.headers),
      );
      expect(resNoImg.createdPropertyIds).toHaveLength(1);
      const noImgRecords = await db
        .select()
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, resNoImg.createdPropertyIds[0]!));
      expect(noImgRecords.length).toBe(0);
    } finally {
      await built.app.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite handle release delay
      }
    }
  });
});

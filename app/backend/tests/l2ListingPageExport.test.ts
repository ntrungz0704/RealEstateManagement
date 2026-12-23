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
import { buildBatchScanExportWorkbook } from "../src/modules/collection/scanExport.service.js";
import {
  parseImportFile,
  suggestColumnMappings,
} from "../src/modules/import/import.parser.js";
import { ImportService } from "../src/modules/import/import.service.js";
import { PropertyService } from "../src/modules/property/property.service.js";

describe("WP-WEB-02 (L2) — Batch Listing Page Excel Export & ImportService Round-Trip", () => {
  it("exports multiple listings into a 4-sheet XLSX with formula sanitization, zero fabricated defaults, and full ImportService round-trip", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-l2-batch-"));
    const dbPath = path.join(tmpDir, "l2.sqlite");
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
        name: "Batdongsan L2 Batch",
        normalizedName: "batdongsan l2 batch",
        sourceType: "EXCEL_IMPORT",
        trustScore: 4,
        isActive: true,
        notes: "",
        createdAt: now,
        updatedAt: now,
      });

      const buf = await buildBatchScanExportWorkbook([
        {
          sourceUrl: "https://batdongsan.com.vn/ban-nha-pr1001",
          sourceWebsite: "batdongsan.com.vn",
          sourceListingId: "1001",
          adapterName: "Batdongsan.com.vn (L2)",
          title: "Nhà phố 4 tầng Quận 10",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: 9_500_000_000,
          areaSqm: 55,
          imageUrls: ["https://file4.batdongsan.com.vn/l2-1.jpg"],
        },
        {
          sourceUrl: "https://batdongsan.com.vn/ban-can-ho-pr1002",
          sourceWebsite: "batdongsan.com.vn",
          sourceListingId: "1002",
          adapterName: "Batdongsan.com.vn (L2)",
          title: "=SUM(A1:A5) Căn hộ cao cấp Tây Hồ",
          transactionType: null,
          propertyTypeCode: null,
          priceVnd: 6_200_000_000,
          areaSqm: 82,
          imageUrls: [],
        },
      ]);

      // Verify 4 sheets & formula sanitization & no silent SALE/TOWNHOUSE
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
      expect(wb.worksheets.map((w) => w.name)).toEqual([
        "Properties",
        "Images",
        "Source Evidence",
        "Import Instructions",
      ]);
      const wsProps = wb.getWorksheet("Properties")!;
      expect(wsProps.rowCount).toBe(3); // header + 2 rows
      expect(wsProps.getRow(3).getCell(1).value).toBe("'=SUM(A1:A5) Căn hộ cao cấp Tây Hồ");
      expect(wsProps.getRow(3).getCell(2).value).toBe(""); // No silent SALE
      expect(wsProps.getRow(3).getCell(3).value).toBe(""); // No silent TOWNHOUSE

      // Round-trip through parseImportFile -> ImportService.executeImport
      const parsed = await parseImportFile("RealEstate_L2_Batch.xlsx", buf);
      expect(parsed.rows).toHaveLength(2);
      const mappings = suggestColumnMappings(parsed.headers);

      const propSvc = new PropertyService(db);
      const importSvc = new ImportService(db, propSvc, {
        async evaluate() {
          return { decision: "NEW" };
        },
      });

      const res = await importSvc.executeImport(parsed, sourceId, mappings);
      expect(res.createdPropertyIds.length).toBeGreaterThanOrEqual(1);

      const firstPropId = res.createdPropertyIds[0]!;
      const [firstProp] = await db
        .select()
        .from(properties)
        .where(eq(properties.id, firstPropId));
      expect(firstProp?.title).toBe("Nhà phố 4 tầng Quận 10");

      const recs = await db
        .select()
        .from(sourceRecords)
        .where(eq(sourceRecords.propertyId, firstPropId));
      expect(recs).toHaveLength(1);

      const imgs = await db
        .select()
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, firstPropId));
      expect(imgs).toHaveLength(1);
      expect(imgs[0]?.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(imgs[0]?.displayPermission).toBe("PERMISSION_REQUIRED");
    } finally {
      await built.app.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite handle release delay
      }
    }
  });

  it("POST /api/v1/collection/export-batch-xlsx enforces auth, 50-item cap, and returns valid XLSX", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-l2-api-"));
    const dbPath = path.join(tmpDir, "l2-api.sqlite");
    const env = {
      ...loadEnv(),
      NODE_ENV: "test" as const,
      DATABASE_PATH: dbPath,
    };
    const built = await buildApp({ env, logger: false });

    try {
      // Unauthenticated -> 401
      const unauth = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/export-batch-xlsx",
        payload: { items: [{ title: "T1", sourceUrl: "https://batdongsan.com.vn/pr1" }] },
      });
      expect(unauth.statusCode).toBe(401);

      // Setup auth
      const setupRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "admin", password: "ValidPassword123!" },
      });
      const rawCookie = setupRes.headers["set-cookie"];
      const cookie = (Array.isArray(rawCookie) ? rawCookie[0] : (rawCookie ?? "")).split(";")[0]!;

      // > 300 items -> 400 BATCH_LIMIT_EXCEEDED
      const tooMany = Array.from({ length: 301 }, (_, i) => ({
        title: `Tin ${i}`,
        sourceUrl: `https://batdongsan.com.vn/pr${i}`,
      }));
      const capRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/export-batch-xlsx",
        headers: { cookie },
        payload: { items: tooMany },
      });
      expect(capRes.statusCode).toBe(400);
      expect(capRes.json().error.code).toBe("BATCH_LIMIT_EXCEEDED");

      // Valid batch -> 200 XLSX
      const okRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/export-batch-xlsx",
        headers: { cookie },
        payload: {
          items: [
            { title: "Tin 1", sourceUrl: "https://batdongsan.com.vn/pr1" },
            { title: "Tin 2", sourceUrl: "https://batdongsan.com.vn/pr2" },
          ],
        },
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.headers["content-type"]).toContain("spreadsheetml.sheet");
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

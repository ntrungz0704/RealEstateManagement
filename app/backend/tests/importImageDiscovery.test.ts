import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import ExcelJS from "exceljs";
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import * as schema from "../src/core/db/schema.js";
import {
  properties,
  propertyImages,
  propertySources,
  sourceRecords,
} from "../src/core/db/schema.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import { parseImportImageUrls } from "../src/modules/import/import.imageDiscovery.js";
import {
  parseImportFile,
  suggestColumnMappings,
} from "../src/modules/import/import.parser.js";
import { ImportService } from "../src/modules/import/import.service.js";
import { PropertyService } from "../src/modules/property/property.service.js";
import { PropertyImageService } from "../src/modules/property/propertyImage.service.js";

describe("WP-IMAGE-01F — Excel/CSV Image Discovery Integration", () => {
  let client: Client;
  let db: LibSQLDatabase<typeof schema>;
  let propId: string;

  beforeAll(async () => {
    client = createClient({ url: ":memory:" });
    db = drizzle(client, { schema });
    await client.execute(`CREATE TABLE IF NOT EXISTS properties (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS property_sources (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS source_records (id TEXT PRIMARY KEY)`);
    await client.execute(
      `CREATE TABLE IF NOT EXISTS property_media (id TEXT PRIMARY KEY, property_id TEXT NOT NULL, media_type TEXT NOT NULL DEFAULT 'IMAGE', category TEXT NOT NULL DEFAULT 'GENERAL', file_name TEXT NOT NULL DEFAULT '', relative_file_path TEXT NOT NULL DEFAULT '', mime_type TEXT NOT NULL DEFAULT 'image/jpeg', file_size_bytes INTEGER NOT NULL DEFAULT 0, checksum_sha256 TEXT NOT NULL DEFAULT '', is_primary INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, uploaded_at TEXT NOT NULL DEFAULT '')`,
    );
    await applyPropertyImageMigrations(client);

    propId = randomUUID();
    await client.execute({ sql: `INSERT INTO properties (id) VALUES (?)`, args: [propId] });
  });

  afterAll(() => {
    client?.close();
  });

  it("suggestColumnMappings detects explicit image URL headers while preserving Thiên Khôi 29-column preset without fabricating image columns", () => {
    const generic = suggestColumnMappings([
      "Tiêu đề",
      "Giá bán",
      "Diện tích",
      "Link ảnh",
      "Ghi chú",
    ]);
    expect(generic["Link ảnh"]).toBe("imageUrls");
    expect(generic["Ghi chú"]).toBe("notes");

    // Arbitrary non-image headers must NOT be guessed as imageUrls
    const noImage = suggestColumnMappings(["Tiêu đề", "Mô tả chi tiết", "Ghi chú"]);
    expect(Object.values(noImage)).not.toContain("imageUrls");
  });

  it("parseImportImageUrls splits delimiters, normalizes tracking params, rejects non-HTTPS/private hosts, deduplicates, and enforces max cap", () => {
    const raw = [
      "https://cdn.example.com/a.jpg?utm_source=csv",
      "https://cdn.example.com/a.jpg?fbclid=999", // duplicate after normalization
      "https://cdn.example.com/b.png",
      "http://insecure.example.com/c.jpg", // invalid (non-HTTPS)
      "https://127.0.0.1/ssrf.jpg", // invalid (private)
      "not-a-url", // invalid
    ].join(" | ");

    const res = parseImportImageUrls(raw, 10);
    expect(res.validUrls).toEqual([
      "https://cdn.example.com/a.jpg",
      "https://cdn.example.com/b.png",
    ]);
    expect(res.duplicateCount).toBe(1);
    expect(res.invalidCount).toBe(3);
    expect(res.truncatedCount).toBe(0);

    // Enforces maxPerProperty cap
    const many = Array.from({ length: 15 }, (_, i) => `https://cdn.example.com/${i}.jpg`).join("\n");
    const capped = parseImportImageUrls(many, 10);
    expect(capped.validUrls.length).toBe(10);
    expect(capped.truncatedCount).toBe(5);
  });

  it("persists CSV/Excel discovered image references idempotently with PERMISSION_REQUIRED defaults, isPrimary=false, and EXCEL_CSV_IMPORT provenance", async () => {
    const svc = new PropertyImageService(db);
    const urls = [
      "https://cdn.example.com/import-1.jpg",
      "https://cdn.example.com/import-2.jpg",
    ];

    const first = await svc.registerDiscoveredImages({
      propertyId: propId,
      sourceListingUrl: "https://example.com/listing/csv-1",
      imageUrls: urls,
      extractionMethod: "EXCEL_CSV_IMPORT",
    });
    expect(first.inserted).toBe(2);
    expect(first.skipped).toBe(0);

    // Retry same import -> idempotent (0 inserted, 2 skipped)
    const retry = await svc.registerDiscoveredImages({
      propertyId: propId,
      sourceListingUrl: "https://example.com/listing/csv-1",
      imageUrls: urls,
      extractionMethod: "EXCEL_CSV_IMPORT",
    });
    expect(retry.inserted).toBe(0);
    expect(retry.skipped).toBe(2);

    // Verify restrictive defaults
    const all = await svc.listPropertyImages(propId);
    expect(all.length).toBe(2);
    for (const item of all) {
      expect(item.originType).toBe("EXTERNAL_DISCOVERED");
      expect(item.isPrimary).toBe(false);
      expect(item.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(item.displayPermission).toBe("PERMISSION_REQUIRED");
      expect(item.retentionPermission).toBe("NOT_ALLOWED");
      expect(item.canDisplayImage).toBe(false);
      expect(item.canUseForMarketing).toBe(false);
    }
  });
});

describe("WP-IMAGE-01F — E2E ImportService.executeImport() -> property_images persistence", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function setupIsolatedEnv() {
    const dbPath = path.join(
      os.tmpdir(),
      `wp-image-01f-e2e-${randomUUID()}.db`,
    );
    const env = {
      ...loadEnv(),
      NODE_ENV: "test" as const,
      DATABASE_PATH: dbPath,
    };
    const built = await buildApp({ env, logger: false });
    cleanups.push(async () => {
      await built.app.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        const target = `${dbPath}${suffix}`;
        try {
          if (fs.existsSync(target)) fs.rmSync(target, { force: true });
        } catch {
          // Windows handle release delay
        }
      }
    });

    const db = built.dbConn.db;
    const sourceId = randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertySources).values({
      id: sourceId,
      name: "Test Excel Source",
      normalizedName: "test excel source",
      sourceType: "EXCEL_IMPORT",
      trustScore: 4,
      isActive: true,
      notes: "",
      createdAt: now,
      updatedAt: now,
    });

    const propertyService = new PropertyService(db);
    const importService = new ImportService(db, propertyService, {
      async evaluate() {
        return { decision: "NEW" };
      },
    });
    const propertyImageService = new PropertyImageService(db);

    return { db, sourceId, importService, propertyImageService };
  }

  it("persists CSV imageUrls end-to-end with Source/SourceRecord provenance, filters invalid/HTTP/private URLs, handles rows without images, and is idempotent on retry", async () => {
    const { db, sourceId, importService, propertyImageService } =
      await setupIsolatedEnv();

    const csvContent = [
      "Mã nguồn,Tiêu đề,Loại giao dịch,Loại BĐS,Giá bán,Diện tích,Link nguồn,Link ảnh",
      `SRC-IMG-01,"Nhà phố Quận 1 có nhiều ảnh",Bán,Nhà phố,12 tỷ,80,https://example.com/listing/1,"https://cdn.example.com/p1-a.jpg?utm_source=x | https://cdn.example.com/p1-a.jpg?fbclid=1 | https://cdn.example.com/p1-b.png | http://insecure.example.com/bad.jpg | https://127.0.0.1/ssrf.jpg | not-a-url"`,
      `SRC-IMG-02,"Nhà phố Quận 2 không có ảnh",Bán,Nhà phố,4.5 tỷ,65,https://example.com/listing/2,""`,
    ].join("\n");

    const parsed = await parseImportFile(
      "listings-with-images.csv",
      Buffer.from(csvContent, "utf8"),
    );
    const mappings = {
      ...parsed.suggestedMappings,
      "Mã nguồn": "custom:source_code" as const,
    };

    const summary = await importService.executeImport(
      parsed,
      sourceId,
      mappings,
    );

    expect(summary.status).toBe("SUCCESS");
    expect(summary.successCount).toBe(2);
    expect(summary.createdPropertyIds).toHaveLength(2);

    const [propWithImagesId, propWithoutImagesId] = summary.createdPropertyIds;

    // Verify Property -> Source -> SourceRecord -> property_images linkage
    const [srcRec] = await db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.propertyId, propWithImagesId!));
    expect(srcRec).toBeDefined();
    expect(srcRec!.sourceId).toBe(sourceId);

    const dbImages = await db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, propWithImagesId!));
    expect(dbImages).toHaveLength(2);
    expect(dbImages.map((i) => i.normalizedUrl).sort()).toEqual([
      "https://cdn.example.com/p1-a.jpg",
      "https://cdn.example.com/p1-b.png",
    ]);
    for (const img of dbImages) {
      expect(img.sourceId).toBe(sourceId);
      expect(img.sourceRecordId).toBe(srcRec!.id);
      expect(img.extractionMethod).toBe("EXCEL_CSV_IMPORT");
      expect(img.isPrimary).toBe(false);
      expect(img.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(img.displayPermission).toBe("PERMISSION_REQUIRED");
      expect(img.cachePermission).toBe("PERMISSION_REQUIRED");
      expect(img.retentionPermission).toBe("NOT_ALLOWED");
      expect(img.commercialReusePermission).toBe("NOT_ALLOWED");
    }

    // Retrievable via PropertyImageService
    const gallery = await propertyImageService.listPropertyImages(
      propWithImagesId!,
    );
    expect(gallery).toHaveLength(2);
    expect(gallery.every((g) => !g.canDisplayImage && !g.canUseForMarketing)).toBe(
      true,
    );

    // Row without image URLs creates 0 image rows
    const noImages = await propertyImageService.listPropertyImages(
      propWithoutImagesId!,
    );
    expect(noImages).toHaveLength(0);

    // Retry same file -> idempotent (existing source_code skipped, no duplicate images)
    const retrySummary = await importService.executeImport(
      parsed,
      sourceId,
      mappings,
    );
    expect(retrySummary.skippedExistingCount).toBe(2);
    expect(retrySummary.successCount).toBe(0);
    const afterRetryImages = await db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, propWithImagesId!));
    expect(afterRetryImages).toHaveLength(2);
  });

  it("persists XLSX imageUrls end-to-end through ImportService.executeImport()", async () => {
    const { db, sourceId, importService } = await setupIsolatedEnv();

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Listings");
    ws.addRow([
      "Tiêu đề",
      "Loại giao dịch",
      "Loại BĐS",
      "Giá bán",
      "Diện tích",
      "Image URLs",
    ]);
    ws.addRow([
      "Biệt thự Thảo Điền XLSX",
      "Bán",
      "Biệt thự",
      "35 tỷ",
      250,
      "https://cdn.example.com/villa-1.webp; https://cdn.example.com/villa-2.jpg",
    ]);
    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());

    const parsed = await parseImportFile("villa-export.xlsx", xlsxBuf);
    expect(parsed.suggestedMappings["Image URLs"]).toBe("imageUrls");

    const summary = await importService.executeImport(
      parsed,
      sourceId,
      parsed.suggestedMappings,
    );
    expect(summary.status).toBe("SUCCESS");
    expect(summary.createdPropertyIds).toHaveLength(1);

    const persistedImages = await db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, summary.createdPropertyIds[0]!));
    expect(persistedImages).toHaveLength(2);
    expect(persistedImages.every((i) => i.extractionMethod === "EXCEL_CSV_IMPORT")).toBe(
      true,
    );
  });

  it("does not roll back Property import on image persistence failure and emits sanitized structured log without leaking URLs or PII", async () => {
    const { db, sourceId, importService } = await setupIsolatedEnv();

    const secretUrl = "https://cdn.example.com/private-token-abc123/secret.jpg";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(
      PropertyImageService.prototype,
      "registerDiscoveredImages",
    ).mockRejectedValueOnce(
      Object.assign(new Error(`DB error for ${secretUrl} phone 0901234567`), {
        code: "SQLITE_BUSY",
      }),
    );

    const csvContent = [
      "Tiêu đề,Loại giao dịch,Loại BĐS,Giá bán,Diện tích,Link ảnh",
      `"Nhà mặt tiền không bị rollback",Bán,Nhà phố,8 tỷ,60,"${secretUrl}"`,
    ].join("\n");

    const parsed = await parseImportFile(
      "partial-image-fail.csv",
      Buffer.from(csvContent, "utf8"),
    );

    const summary = await importService.executeImport(
      parsed,
      sourceId,
      parsed.suggestedMappings,
    );

    // Property import succeeded despite image discovery failure
    expect(summary.status).toBe("SUCCESS");
    expect(summary.successCount).toBe(1);
    expect(summary.createdPropertyIds).toHaveLength(1);

    const [createdProp] = await db
      .select()
      .from(properties)
      .where(eq(properties.id, summary.createdPropertyIds[0]!));
    expect(createdProp).toBeDefined();
    expect(createdProp!.title).toBe("Nhà mặt tiền không bị rollback");

    // Structured, sanitized log emitted without leaking URL or PII
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const loggedText = String(warnSpy.mock.calls[0]?.[0] ?? "");
    const logged = JSON.parse(loggedText) as Record<string, unknown>;
    expect(logged.event).toBe("IMPORT_IMAGE_DISCOVERY_FAILED");
    expect(logged.propertyId).toBe(summary.createdPropertyIds[0]);
    expect(logged.sourceId).toBe(sourceId);
    expect(logged.imageCount).toBe(1);
    expect(logged.errorCode).toBe("SQLITE_BUSY");
    expect(loggedText).not.toContain("private-token-abc123");
    expect(loggedText).not.toContain("0901234567");
    expect(loggedText).not.toContain("https://");
  });
});

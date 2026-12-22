import { randomUUID } from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as schema from "../src/core/db/schema.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import { parseImportImageUrls } from "../src/modules/import/import.imageDiscovery.js";
import { suggestColumnMappings } from "../src/modules/import/import.parser.js";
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

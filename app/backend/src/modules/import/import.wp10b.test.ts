import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createSqliteConnection,
  type SqliteConnection,
} from "../../core/db/sqlite.js";
import {
  applyAuthMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../../core/db/migrate.js";
import { applyDuplicateMigrations } from "../duplicate/duplicate.migrations.js";
import {
  properties,
  propertySources,
  sourceRecords,
} from "../../core/db/schema.js";
import { PropertyService } from "../property/property.service.js";
import { parseImportFile } from "./import.parser.js";
import { generateErrorReportCsv, ImportService } from "./import.service.js";
import type { DuplicateDecisionProvider } from "./import.types.js";

const alwaysNewProvider: DuplicateDecisionProvider = {
  async evaluate() {
    return { decision: "NEW" };
  },
};

function buildThienKhoiCsv(rows: Array<Record<string, string>>): Buffer {
  const headers = [
    "Mã nguồn Thiên Khôi",
    "Tiêu đề",
    "Loại giao dịch",
    "Loại BĐS",
    "Giá chào",
    "Diện tích đất",
    "Tỉnh/thành",
    "Khu vực",
    "Phường/xã",
    "Địa chỉ chi tiết",
    "Trạng thái",
    "URL nguồn",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      headers.map((h) => `"${(r[h] ?? "").replace(/"/g, '""')}"`).join(","),
    ),
  ];
  return Buffer.from("\uFEFF" + lines.join("\r\n"), "utf8");
}

describe("WP-10B ImportService chunked transaction, idempotency, rollback, resume & provenance", () => {
  let conn: SqliteConnection;
  let propertyService: PropertyService;
  let sourceId: string;

  beforeEach(async () => {
    conn = await createSqliteConnection(":memory:");
    await applyAuthMigrations(conn.client);
    await applySourceMigrations(conn.client);
    await applyPropertyMigrations(conn.client);
    await applyDuplicateMigrations(conn.client);
    propertyService = new PropertyService(conn.db);

    sourceId = "11111111-1111-4111-8111-111111111111";
    const now = new Date().toISOString();
    await conn.db.insert(propertySources).values({
      id: sourceId,
      name: "Thiên Khôi Test",
      normalizedName: "thien khoi test",
      sourceType: "EXCEL_IMPORT",
      trustScore: 4,
      isActive: true,
      notes: "",
      createdAt: now,
      updatedAt: now,
    });
  });

  afterEach(() => {
    conn?.close();
  });

  it("enforces OD-10A-02 idempotency: skips existing source_code without overwriting existing Property, and preserves SourceRecord provenance", async () => {
    const importService = new ImportService(
      conn.db,
      propertyService,
      alwaysNewProvider,
    );

    const csv1 = buildThienKhoiCsv([
      {
        "Mã nguồn Thiên Khôi": "TK-001",
        "Tiêu đề": "Nhà phố Quận 7 giá gốc",
        "Loại giao dịch": "Bán",
        "Loại BĐS": "Nhà phố",
        "Giá chào": "5000000000",
        "Diện tích đất": "80",
        "Tỉnh/thành": "TP.HCM",
        "Khu vực": "Quận 7",
        "Phường/xã": "Tân Phong",
        "Địa chỉ chi tiết": "123 Nguyễn Văn Linh",
        "Trạng thái": "Đang bán",
        "URL nguồn": "https://example.com/tk-001",
      },
    ]);

    const parsed1 = await parseImportFile("batch1.csv", csv1);
    const res1 = await importService.executeImport(
      parsed1,
      sourceId,
      parsed1.suggestedMappings,
    );
    expect(res1.errors).toEqual([]);
    expect(res1.status).toBe("SUCCESS");
    expect(res1.successCount).toBe(1);
    expect(res1.skippedExistingCount).toBe(0);

    // Provenance check
    const srs = await conn.db.select().from(sourceRecords);
    expect(srs.length).toBe(1);
    expect(srs[0]?.propertyId).toBe(res1.createdPropertyIds[0]);
    expect(srs[0]?.rawPayload).toContain("TK-001");

    // Re-import same source_code with modified price & title -> MUST SKIP and NOT overwrite
    const csv2 = buildThienKhoiCsv([
      {
        "Mã nguồn Thiên Khôi": "TK-001",
        "Tiêu đề": "TIÊU ĐỀ ĐÃ SỬA KHÔNG ĐƯỢC GHI ĐÈ",
        "Loại giao dịch": "Bán",
        "Loại BĐS": "Nhà phố",
        "Giá chào": "9999000000",
        "Diện tích đất": "80",
        "Tỉnh/thành": "TP.HCM",
        "Khu vực": "Quận 7",
        "Phường/xã": "Tân Phong",
        "Địa chỉ chi tiết": "123 Nguyễn Văn Linh",
        "Trạng thái": "TRANSACTED",
        "URL nguồn": "https://example.com/tk-001",
      },
    ]);
    const parsed2 = await parseImportFile("batch2.csv", csv2);
    const res2 = await importService.executeImport(
      parsed2,
      sourceId,
      parsed2.suggestedMappings,
    );
    expect(res2.status).toBe("SUCCESS");
    expect(res2.successCount).toBe(0);
    expect(res2.skippedExistingCount).toBe(1);

    const [prop] = await conn.db
      .select()
      .from(properties)
      .where(eq(properties.id, res1.createdPropertyIds[0]!));
    expect(prop?.title).toBe("Nhà phố Quận 7 giá gốc");
    expect(prop?.priceVnd).toBe(5000000000);
  });

  it("rolls back failed chunk transaction while preserving committed chunks, and supports safe retry/resume without duplicates", async () => {
    let callCount = 0;
    const flakyProvider: DuplicateDecisionProvider = {
      async evaluate() {
        callCount++;
        // Chunk 1 has rows 1..2 (succeeds); Chunk 2 has rows 3..4 (row 4 throws -> rolls back row 3 & 4)
        if (callCount === 4) {
          throw new Error("Simulated DB failure on row 4");
        }
        return { decision: "NEW" };
      },
    };

    const importService = new ImportService(
      conn.db,
      propertyService,
      flakyProvider,
    );

    const csv = buildThienKhoiCsv([
      {
        "Mã nguồn Thiên Khôi": "TK-101",
        "Tiêu đề": "Nhà 1",
        "Giá chào": "1000000000",
      },
      {
        "Mã nguồn Thiên Khôi": "TK-102",
        "Tiêu đề": "Nhà 2",
        "Giá chào": "2000000000",
      },
      {
        "Mã nguồn Thiên Khôi": "TK-103",
        "Tiêu đề": "Nhà 3",
        "Giá chào": "3000000000",
      },
      {
        "Mã nguồn Thiên Khôi": "TK-104",
        "Tiêu đề": "Nhà 4",
        "Giá chào": "4000000000",
      },
    ]);

    const parsed = await parseImportFile("chunked.csv", csv);
    const res = await importService.executeImport(
      parsed,
      sourceId,
      parsed.suggestedMappings,
      "TOWNHOUSE",
      { chunkSize: 2, batchKey: "batch-rollback-test" },
    );

    expect(res.status).toBe("PARTIAL");
    expect(res.batchKey).toBe("batch-rollback-test");
    expect(res.successCount).toBe(2);
    expect(res.errorCount).toBe(2);
    expect(res.chunkSummaries.map((c) => c.status)).toEqual([
      "COMMITTED",
      "FAILED",
    ]);

    // Verify DB only has 2 properties (row 3 was rolled back along with row 4!)
    const propsAfterFailure = await conn.db.select().from(properties);
    expect(propsAfterFailure.length).toBe(2);

    // Error report CSV includes failed rows
    const errCsv = generateErrorReportCsv(res.errors);
    expect(errCsv).toContain("Simulated DB failure on row 4");

    // Now retry the full file with healthy provider -> rows 1..2 skipped, rows 3..4 inserted (0 duplicates)
    const healthyService = new ImportService(
      conn.db,
      propertyService,
      alwaysNewProvider,
    );
    const retryRes = await healthyService.executeImport(
      parsed,
      sourceId,
      parsed.suggestedMappings,
      "TOWNHOUSE",
      { chunkSize: 2 },
    );
    expect(retryRes.status).toBe("SUCCESS");
    expect(retryRes.skippedExistingCount).toBe(2);
    expect(retryRes.successCount).toBe(2);

    const propsAfterRetry = await conn.db.select().from(properties);
    expect(propsAfterRetry.length).toBe(4);
  });

  it("handles invalid rows and TQ-01 PENDING_REVIEW duplicates in the same batch", async () => {
    // Seed an existing target property for TQ-01 MEDIUM duplicate
    const existing = await propertyService.createProperty({
      title: "Nhà phố Quận 1",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 8000000000,
      areaSqm: 60,
      sourceId,
    });

    const dupProvider: DuplicateDecisionProvider = {
      async evaluate(normalized) {
        if (normalized.title.includes("Trùng")) {
          return {
            decision: "PENDING_REVIEW",
            candidatePropertyId: existing.id,
            score: 65,
            tier: "MEDIUM",
            signals: ["DISTRICT_MATCH", "PRICE_CLOSE"],
            reason: "Nghi vấn trùng lặp mức MEDIUM",
          };
        }
        return { decision: "NEW" };
      },
    };

    const importService = new ImportService(
      conn.db,
      propertyService,
      dupProvider,
    );

    const csv = buildThienKhoiCsv([
      { "Mã nguồn Thiên Khôi": "TK-201", "Tiêu đề": "" }, // Invalid: missing title
      {
        "Mã nguồn Thiên Khôi": "TK-202",
        "Tiêu đề": "Nhà Trùng Quận 1",
        "Giá chào": "8100000000",
      },
    ]);

    const parsed = await parseImportFile("mixed.csv", csv);
    const preview = importService.previewImport(
      parsed,
      parsed.suggestedMappings,
    );
    expect(preview.invalidCount).toBe(1);
    expect(preview.validCount).toBe(1);

    const res = await importService.executeImport(
      parsed,
      sourceId,
      parsed.suggestedMappings,
    );
    expect(res.status).toBe("PARTIAL");
    expect(res.errorCount).toBe(1);
    expect(res.pendingDuplicateCount).toBe(1);
    expect(res.successCount).toBe(0);
  });
});

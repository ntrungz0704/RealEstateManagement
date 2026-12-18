import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildApp } from "../src/app.js";
import {
  mapAndNormalizeRow,
  normalizeAreaSqm,
  normalizePriceVnd,
} from "../src/modules/import/import.normalizer.js";
import {
  ImportParseError,
  parseImportFile,
} from "../src/modules/import/import.parser.js";
import {
  generateErrorReportCsv,
  ImportService,
  validateColumnMappings,
} from "../src/modules/import/import.service.js";
import {
  DEFAULT_PROPERTY_TYPES,
  type PropertyTypeDefinition,
} from "../src/modules/property/propertyTypeConfig.js";
import { PropertyService } from "../src/modules/property/property.service.js";
import {
  crawlJobs,
  crawlResults,
  properties,
  propertySources,
  sourceRecords,
} from "../src/core/db/schema.js";

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop()!;
    await fn();
  }
});

async function setupAuthedApp() {
  const dbPath = path.join(
    os.tmpdir(),
    `import-test-${crypto.randomUUID()}.db`,
  );
  const prevDbPath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = dbPath;
  const ctx = await buildApp({ databasePath: dbPath });
  cleanups.push(async () => {
    process.env.DATABASE_PATH = prevDbPath;
    await ctx.app.close();
    for (const suffix of ["", "-wal", "-shm"]) {
      const target = `${dbPath}${suffix}`;
      try {
        if (fs.existsSync(target)) {
          fs.rmSync(target, { force: true });
        }
      } catch {
        // Windows @libsql/client may hold file handle briefly
      }
    }
  });

  const setupRes = await ctx.app.inject({
    method: "POST",
    url: "/api/v1/auth/setup",
    payload: {
      username: "admin",
      password: "StrongPassword123!",
    },
  });
  const setCookie = setupRes.headers["set-cookie"];
  const rawCookie = Array.isArray(setCookie)
    ? setCookie[0]!
    : (setCookie ?? "");
  const cookie = rawCookie.split(";")[0] ?? "";
  return { app: ctx.app, db: ctx.dbConn.db, cookie };
}

async function buildXlsxBuffer(
  rows: Array<Array<string | number>>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Properties");
  for (const row of rows) {
    ws.addRow(row);
  }
  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

describe("PBI-009 File Parsing & Normalization", () => {
  it("parses valid .xlsx and .csv with Vietnamese UTF-8 and quoted commas", async () => {
    const xlsxBuf = await buildXlsxBuffer([
      ["Tiêu đề", "Giá", "Diện tích", "Ghi chú"],
      ["Nhà phố Quận 7", "7.5 tỷ", "100 m2", "Đường nhựa 8m"],
      ["", "", "", ""], // empty row skipped
    ]);
    const parsedXlsx = await parseImportFile("bds.xlsx", xlsxBuf);
    expect(parsedXlsx.fileType).toBe("XLSX");
    expect(parsedXlsx.headers).toEqual([
      "Tiêu đề",
      "Giá",
      "Diện tích",
      "Ghi chú",
    ]);
    expect(parsedXlsx.rows).toHaveLength(1);
    expect(parsedXlsx.suggestedMappings["Tiêu đề"]).toBe("title");

    const csvText =
      '\uFEFFTiêu đề,Giá,Diện tích,Ghi chú\r\n"Nhà phố, Quận 7","7,5 tỷ","100m²","Gần chợ, trường học"\r\n';
    const parsedCsv = await parseImportFile(
      "bds.csv",
      Buffer.from(csvText, "utf8"),
    );
    expect(parsedCsv.fileType).toBe("CSV");
    expect(parsedCsv.rows).toHaveLength(1);
    expect(parsedCsv.rows[0]!.raw["Tiêu đề"]).toBe("Nhà phố, Quận 7");
  });

  it("rejects empty, unsupported, corrupted, duplicate-header, and malformed files", async () => {
    await expect(parseImportFile("empty.csv", Buffer.from(""))).rejects.toThrow(
      ImportParseError,
    );

    await expect(
      parseImportFile("bad.txt", Buffer.from("a,b\n1,2")),
    ).rejects.toThrow(ImportParseError);

    await expect(
      parseImportFile("corrupt.xlsx", Buffer.from("not-an-xlsx-file")),
    ).rejects.toThrow(ImportParseError);

    await expect(
      parseImportFile("dup.csv", Buffer.from("Tiêu đề,Tiêu đề\nA,B")),
    ).rejects.toThrow(ImportParseError);

    await expect(
      parseImportFile("no-data.csv", Buffer.from("Tiêu đề,Giá\n")),
    ).rejects.toThrow(ImportParseError);

    await expect(
      parseImportFile("malformed.csv", Buffer.from("Tiêu đề,Giá\nA,B,C")),
    ).rejects.toThrow(ImportParseError);
  });

  it("normalizes Vietnamese prices and areas accurately and rejects invalid formats", () => {
    expect(normalizePriceVnd("7.5 tỷ").value).toBe(7_500_000_000);
    expect(normalizePriceVnd("7,5 tỷ").value).toBe(7_500_000_000);
    expect(normalizePriceVnd("500 triệu").value).toBe(500_000_000);
    expect(normalizePriceVnd("7500000000").value).toBe(7_500_000_000);
    expect(normalizePriceVnd("500.000.000").value).toBe(500_000_000);
    expect(normalizePriceVnd("").value).toBeNull();
    expect(normalizePriceVnd("-100").error).toBeDefined();
    expect(normalizePriceVnd("abc").error).toBeDefined();

    expect(normalizeAreaSqm("100").value).toBe(100);
    expect(normalizeAreaSqm("100 m2").value).toBe(100);
    expect(normalizeAreaSqm("100m²").value).toBe(100);
    expect(normalizeAreaSqm("85,5 mét vuông").value).toBe(85.5);
    expect(normalizeAreaSqm("0").error).toBeDefined();
    expect(normalizeAreaSqm("-10").error).toBeDefined();
    expect(normalizeAreaSqm("100 ha").error).toBeDefined();
  });

  it("validates column mappings (missing title, duplicate target, invalid target, custom field)", () => {
    expect(() => validateColumnMappings({ Giá: "priceVnd" })).toThrow(
      /Tiêu đề/,
    );

    expect(() => validateColumnMappings({ A: "title", B: "title" })).toThrow(
      /nhiều lần/,
    );

    expect(() =>
      validateColumnMappings({ A: "title", B: "invalidField" as never }),
    ).toThrow(/không hợp lệ/);

    expect(() =>
      validateColumnMappings({ A: "title", B: "custom:huong_nha" }),
    ).not.toThrow();
  });

  it("escapes CSV error reports and prevents formula injection", () => {
    const csv = generateErrorReportCsv([
      {
        rowNumber: 2,
        sourceColumn: "Tiêu đề",
        targetField: "title",
        originalValue: "=CMD|'/C calc'!A0",
        message: "Lỗi, cần kiểm tra",
      },
    ]);
    expect(csv).toContain("'=CMD|'/C calc'!A0");
    expect(csv).toContain('"Lỗi, cần kiểm tra"');
  });
});

describe("PBI-009 Import API, Persistence & Duplicate Boundary", () => {
  it("supports parse -> preview (no DB mutation) -> execute (PARTIAL with per-row isolation) -> error report", async () => {
    const { app, db, cookie } = await setupAuthedApp();

    const sourceId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertySources).values({
      id: sourceId,
      name: "Nguồn Excel Test",
      normalizedName: "nguon excel test",
      sourceType: "BROKER",
      reliabilityScore: 80,
      createdAt: now,
      updatedAt: now,
    });

    const csvContent = [
      "Tiêu đề,Giá,Diện tích,Loại giao dịch",
      "Nhà phố Thảo Điền,12.5 tỷ,120 m2,SALE",
      ",5 tỷ,80 m2,SALE", // invalid: missing title
      "Căn hộ Q2,abc,60 m2,RENT", // invalid: bad price
    ].join("\n");

    const boundary = "----FormBoundaryPBI009";
    const multipartBody =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="test.csv"\r\n` +
      `Content-Type: text/csv\r\n\r\n` +
      `${csvContent}\r\n` +
      `--${boundary}--\r\n`;

    const parseRes = await app.inject({
      method: "POST",
      url: "/api/v1/import/parse",
      headers: {
        cookie,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload: multipartBody,
    });
    expect(parseRes.statusCode).toBe(200);
    const { uploadId, suggestedMappings } = parseRes.json().data;

    // Preview must not mutate properties
    const previewRes = await app.inject({
      method: "POST",
      url: "/api/v1/import/preview",
      headers: { cookie },
      payload: { uploadId, mappings: suggestedMappings },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().data.validCount).toBe(1);
    expect(previewRes.json().data.invalidCount).toBe(2);
    expect(await db.select().from(properties)).toHaveLength(0);

    // Execute import
    const execRes = await app.inject({
      method: "POST",
      url: "/api/v1/import/execute",
      headers: { cookie },
      payload: { uploadId, sourceId, mappings: suggestedMappings },
    });
    expect(execRes.statusCode).toBe(200);
    const summary = execRes.json().data;
    expect(summary.status).toBe("PARTIAL");
    expect(summary.totalItems).toBe(3);
    expect(summary.successCount).toBe(1);
    expect(summary.pendingDuplicateCount).toBe(0);
    expect(summary.errorCount).toBe(2);

    // Duplicate execution prevented
    const dupExec = await app.inject({
      method: "POST",
      url: "/api/v1/import/execute",
      headers: { cookie },
      payload: { uploadId, sourceId, mappings: suggestedMappings },
    });
    expect(dupExec.statusCode).toBe(404);

    // Verify DB persistence: fail-safe default provider creates SourceRecord (PENDING_REVIEW) & CrawlResult, no Property
    const jobs = await db.select().from(crawlJobs);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.status).toBe("PARTIAL");
    expect(await db.select().from(sourceRecords)).toHaveLength(1);
    expect(await db.select().from(crawlResults)).toHaveLength(3);
    expect(await db.select().from(properties)).toHaveLength(1);

    // Error report download
    const reportRes = await app.inject({
      method: "POST",
      url: "/api/v1/import/error-report",
      headers: { cookie },
      payload: { errors: summary.errors },
    });
    expect(reportRes.statusCode).toBe(200);
    expect(reportRes.headers["content-type"]).toContain("text/csv");
  });

  it("handles NEW, AUTO_MERGED, and PENDING_REVIEW via DuplicateDecisionProvider boundary", async () => {
    const { db } = await setupAuthedApp();
    const sourceId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertySources).values({
      id: sourceId,
      name: "Nguồn Dup Boundary",
      normalizedName: "nguon dup boundary",
      sourceType: "BROKER",
      reliabilityScore: 80,
      createdAt: now,
      updatedAt: now,
    });

    const propertyService = new PropertyService(db);
    const existingProp = await propertyService.createProperty({
      title: "Existing Prop",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
    });

    let callIdx = 0;
    const mockProvider = {
      async evaluate() {
        callIdx++;
        if (callIdx === 1) return { decision: "NEW" as const };
        if (callIdx === 2)
          return {
            decision: "AUTO_MERGED" as const,
            matchedPropertyId: existingProp.id,
          };
        return {
          decision: "PENDING_REVIEW" as const,
          candidatePropertyId: existingProp.id,
          score: 65,
          tier: "MEDIUM" as const,
          signals: ["exact_address"],
          reason: "Suspected duplicate",
        };
      },
    };

    const importService = new ImportService(db, propertyService, mockProvider);
    const parsed = await parseImportFile(
      "dup-boundary.csv",
      Buffer.from("Tiêu đề\nBĐS 1\nBĐS 2\nBĐS 3", "utf8"),
    );

    const summary = await importService.executeImport(parsed, sourceId, {
      "Tiêu đề": "title",
    });
    expect(summary.status).toBe("SUCCESS");
    expect(summary.successCount).toBe(1);
    expect(summary.autoMergedCount).toBe(1);
    expect(summary.pendingDuplicateCount).toBe(1);
  });

  it("DEF-01 & DEF-04: rejects AUTO_MERGED to nonexistent property and rejects inactive Source Profile", async () => {
    const { db } = await setupAuthedApp();
    const inactiveSourceId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertySources).values({
      id: inactiveSourceId,
      name: "Nguồn Ngừng Hoạt Động",
      normalizedName: "nguon ngung hoat dong",
      sourceType: "BROKER",
      trustScore: 3,
      isActive: false,
      createdAt: now,
      updatedAt: now,
    });

    const propertyService = new PropertyService(db);
    const importService = new ImportService(db, propertyService);
    const parsed = await parseImportFile(
      "inactive.csv",
      Buffer.from("Tiêu đề\nBĐS 1", "utf8"),
    );

    await expect(
      importService.executeImport(parsed, inactiveSourceId, {
        "Tiêu đề": "title",
      }),
    ).rejects.toThrow(/ngừng hoạt động/);
    expect(await db.select().from(crawlJobs)).toHaveLength(0);

    // Active source + AUTO_MERGED to nonexistent property
    const activeSourceId = crypto.randomUUID();
    await db.insert(propertySources).values({
      id: activeSourceId,
      name: "Nguồn Hoạt Động",
      normalizedName: "nguon hoat dong",
      sourceType: "BROKER",
      trustScore: 3,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const badAutoMergeService = new ImportService(db, propertyService, {
      async evaluate() {
        return {
          decision: "AUTO_MERGED" as const,
          matchedPropertyId: crypto.randomUUID(),
        };
      },
    });

    const badSummary = await badAutoMergeService.executeImport(
      parsed,
      activeSourceId,
      { "Tiêu đề": "title" },
    );
    expect(badSummary.status).toBe("FAILED");
    expect(badSummary.errorCount).toBe(1);
    expect(await db.select().from(sourceRecords)).toHaveLength(0);
  });

  it("DEF-02: rolls back Property atomically if SourceRecord insertion fails, while subsequent row succeeds", async () => {
    const { db } = await setupAuthedApp();
    const sourceId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertySources).values({
      id: sourceId,
      name: "Nguồn Atomic Test",
      normalizedName: "nguon atomic test",
      sourceType: "BROKER",
      trustScore: 3,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const propertyService = new PropertyService(db);
    const importService = new ImportService(db, propertyService, {
      async evaluate() {
        return { decision: "NEW" as const };
      },
    });

    // Inject failure on first sourceRecords insert only
    const origInsert = db.insert.bind(db);
    let sourceRecordInsertCount = 0;
    db.insert = ((table: unknown) => {
      if (table === sourceRecords) {
        sourceRecordInsertCount++;
        if (sourceRecordInsertCount === 1) {
          return {
            values: async () => {
              throw new Error("Simulated SourceRecord failure");
            },
          } as never;
        }
      }
      return origInsert(table as never);
    }) as typeof db.insert;

    const parsed = await parseImportFile(
      "atomic.csv",
      Buffer.from("Tiêu đề\nBĐS Lỗi Rollback\nBĐS Thành Công", "utf8"),
    );

    const summary = await importService.executeImport(parsed, sourceId, {
      "Tiêu đề": "title",
    });

    expect(summary.status).toBe("PARTIAL");
    expect(summary.successCount).toBe(1);
    expect(summary.errorCount).toBe(1);
    // First property must have been rolled back; only second property exists
    const persistedProps = await db.select().from(properties);
    expect(persistedProps).toHaveLength(1);
    expect(persistedProps[0]!.title).toBe("BĐS Thành Công");
  });

  it("DEF-03: validates Custom Fields (NUMBER, BOOLEAN, unknown key) against PropertyTypeDefinition", async () => {
    const { db } = await setupAuthedApp();
    const propertyService = new PropertyService(db);
    const importService = new ImportService(db, propertyService);

    const parsed = await parseImportFile(
      "custom.csv",
      Buffer.from(
        "Tiêu đề,Số phòng ngủ,Có hồ bơi\nBiệt thự A,4,có\nBiệt thự B,abc,không",
        "utf8",
      ),
    );

    const preview = importService.previewImport(
      parsed,
      {
        "Tiêu đề": "title",
        "Số phòng ngủ": "custom:bedrooms",
        "Có hồ bơi": "custom:has_pool",
      },
      "VILLA",
    );

    expect(preview.validCount).toBe(1);
    expect(preview.invalidCount).toBe(1);
    expect(preview.rows[0]!.normalized?.customFields).toEqual([
      {
        fieldKey: "bedrooms",
        fieldLabel: "Số phòng ngủ",
        fieldValue: "4",
        valueType: "NUMBER",
      },
      {
        fieldKey: "has_pool",
        fieldLabel: "Có hồ bơi",
        fieldValue: "true",
        valueType: "BOOLEAN",
      },
    ]);
  });

  it("DEF-05: validates DATE Custom Fields, preserves valueType DATE, and persists via PropertyService", async () => {
    const { db } = await setupAuthedApp();
    const dateCatalog: PropertyTypeDefinition[] = [
      ...DEFAULT_PROPERTY_TYPES.filter((t) => t.code !== "TOWNHOUSE"),
      {
        ...DEFAULT_PROPERTY_TYPES.find((t) => t.code === "TOWNHOUSE")!,
        customFields: [
          ...DEFAULT_PROPERTY_TYPES.find((t) => t.code === "TOWNHOUSE")!
            .customFields,
          {
            fieldKey: "handover_date",
            fieldLabel: "Ngày bàn giao",
            valueType: "DATE",
          },
        ],
      },
    ];

    const validRow = mapAndNormalizeRow(
      2,
      { "Tiêu đề": "Nhà phố A", "Ngày bàn giao": "2026-06-15" },
      { "Tiêu đề": "title", "Ngày bàn giao": "custom:handover_date" },
      dateCatalog,
      "TOWNHOUSE",
    );
    expect(validRow.errors).toHaveLength(0);
    expect(validRow.normalized?.customFields).toEqual([
      {
        fieldKey: "handover_date",
        fieldLabel: "Ngày bàn giao",
        fieldValue: "2026-06-15",
        valueType: "DATE",
      },
    ]);

    const validLeap = mapAndNormalizeRow(
      2,
      { "Tiêu đề": "Nhà phố Leap", "Ngày bàn giao": "2024-02-29" },
      { "Tiêu đề": "title", "Ngày bàn giao": "custom:handover_date" },
      dateCatalog,
      "TOWNHOUSE",
    );
    expect(validLeap.errors).toHaveLength(0);
    expect(validLeap.normalized?.customFields[0]?.fieldValue).toBe(
      "2024-02-29",
    );

    const invalidDates = [
      "2025-02-29",
      "2026-02-31",
      "2026-01-00",
      "2026-13-01",
      "khong-phai-ngay",
    ];
    for (const badDate of invalidDates) {
      const invalidRow = mapAndNormalizeRow(
        3,
        { "Tiêu đề": "Nhà phố B", "Ngày bàn giao": badDate },
        { "Tiêu đề": "title", "Ngày bàn giao": "custom:handover_date" },
        dateCatalog,
        "TOWNHOUSE",
      );
      expect(invalidRow.normalized).toBeNull();
      expect(invalidRow.errors).toHaveLength(1);
      expect(invalidRow.errors[0]!.targetField).toBe("custom:handover_date");
    }

    const emptyRow = mapAndNormalizeRow(
      4,
      { "Tiêu đề": "Nhà phố C", "Ngày bàn giao": "" },
      { "Tiêu đề": "title", "Ngày bàn giao": "custom:handover_date" },
      dateCatalog,
      "TOWNHOUSE",
    );
    expect(emptyRow.errors).toHaveLength(0);
    expect(emptyRow.normalized?.customFields).toEqual([]);

    // Verify PropertyService accepts the normalized DATE value
    const townhouse = DEFAULT_PROPERTY_TYPES.find(
      (t) => t.code === "TOWNHOUSE",
    )!;
    const mutableFields = townhouse.customFields as Array<{
      fieldKey: string;
      fieldLabel: string;
      valueType: string;
    }>;
    mutableFields.push({
      fieldKey: "handover_date",
      fieldLabel: "Ngày bàn giao",
      valueType: "DATE",
    });
    try {
      const propertyService = new PropertyService(db);
      const created = await propertyService.createProperty({
        title: validRow.normalized!.title,
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        customFields: validRow.normalized!.customFields,
      });
      expect(created.id).toBeDefined();

      // PropertyService rejects impossible calendar dates directly
      await expect(
        propertyService.createProperty({
          title: "Nhà phố Invalid Date",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          customFields: [
            {
              fieldKey: "handover_date",
              fieldValue: "2026-02-31",
            },
          ],
        }),
      ).rejects.toThrow(/ngày hợp lệ/);

      await expect(
        propertyService.createProperty({
          title: "Nhà phố Invalid Leap",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          customFields: [
            {
              fieldKey: "handover_date",
              fieldValue: "2025-02-29",
            },
          ],
        }),
      ).rejects.toThrow(/ngày hợp lệ/);
    } finally {
      mutableFields.pop();
    }
  });
});

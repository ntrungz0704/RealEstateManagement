import { existsSync, readFileSync } from "node:fs";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_IMPORT_CHUNK_SIZE,
  THIENKHOI_29COL_PRESET,
  applyPresetMapping,
  detectPresetForHeaders,
  processInChunks,
} from "./import.presets.js";
import { suggestColumnMappings } from "./import.parser.js";

describe("WP-10B Thiên Khôi 29-column Preset & Chunked Engine", () => {
  it("detects and maps all 29 Thiên Khôi columns regardless of column order or UTF-8 BOM", () => {
    const columns = Object.keys(THIENKHOI_29COL_PRESET.columnMappings);
    const reversedWithBom = [...columns].reverse();
    reversedWithBom[0] = `\uFEFF${reversedWithBom[0]}`;

    const detected = detectPresetForHeaders(reversedWithBom);
    expect(detected?.id).toBe("thienkhoi-29col-v1");

    const applied = applyPresetMapping(reversedWithBom, detected!);
    expect(applied.missingRequired).toEqual([]);
    expect(applied.unknownColumns).toEqual([]);
    expect(applied.mappings["Tiêu đề"]).toBe("title");
    expect(applied.mappings["Giá chào"]).toBe("priceVnd");
    expect(applied.mappings["Diện tích đất"]).toBe("areaSqm");
    expect(applied.mappings["URL nguồn"]).toBe("externalUrl");

    const suggested = suggestColumnMappings(reversedWithBom);
    expect(suggested["Mã nguồn Thiên Khôi"]).toBe("custom:source_code");
  });

  it("reports missing required columns and unknown columns safely", () => {
    const applied = applyPresetMapping(
      ["Tiêu đề", "Cột lạ không xác định"],
      THIENKHOI_29COL_PRESET,
    );
    expect(applied.missingRequired).toEqual(["Mã nguồn Thiên Khôi"]);
    expect(applied.unknownColumns).toEqual(["Cột lạ không xác định"]);
  });

  it("OD-10A-01: processes rows in 200-record chunks with partial commit isolation and cancellation", async () => {
    const rows = Array.from({ length: 450 }, (_, idx) => idx + 1);
    const results = await processInChunks(
      rows,
      DEFAULT_IMPORT_CHUNK_SIZE,
      async (chunk, chunkIndex) => {
        if (chunkIndex === 1) {
          throw new Error("Simulated chunk transaction failure");
        }
        return chunk.map((n) => ({ row: n, status: "IMPORTED" as const }));
      },
    );

    expect(results).toHaveLength(3);
    expect(results[0]?.status).toBe("COMMITTED");
    expect(results[0]?.items).toHaveLength(200);
    expect(results[1]?.status).toBe("FAILED");
    expect(results[1]?.errorMessage).toContain("Simulated chunk");
    expect(results[2]?.status).toBe("COMMITTED");
    expect(results[2]?.items).toHaveLength(50);

    // Verify AbortSignal cancellation
    const controller = new AbortController();
    controller.abort();
    const cancelled = await processInChunks(
      rows,
      DEFAULT_IMPORT_CHUNK_SIZE,
      async (chunk) => chunk,
      { signal: controller.signal },
    );
    expect(cancelled.every((c) => c.status === "CANCELLED")).toBe(true);
  });

  it("Real-data read-only dry-run on Nguon1712.csv (5,594 rows) without DB writes", () => {
    const csvPath = "E:/RealEstateManagement old/Nguon1712.csv";
    if (!existsSync(csvPath)) {
      return;
    }
    const raw = readFileSync(csvPath, "utf8");
    const parsed = Papa.parse<Record<string, string>>(raw, {
      header: true,
      skipEmptyLines: true,
    });
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.data).toHaveLength(5594);

    const headers = parsed.meta.fields ?? [];
    const preset = detectPresetForHeaders(headers);
    expect(preset?.id).toBe("thienkhoi-29col-v1");
    const { missingRequired, unknownColumns } = applyPresetMapping(
      headers,
      preset!,
    );
    expect(missingRequired).toEqual([]);
    expect(unknownColumns).toEqual([]);
  });
});
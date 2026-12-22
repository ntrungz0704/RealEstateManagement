import crypto from "node:crypto";
import path from "node:path";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import {
  ImportParseError,
  MAX_IMPORT_FILE_SIZE_BYTES,
  suggestColumnMappings,
} from "./import.parser.js";
import { detectPresetForHeaders } from "./import.presets.js";

export type InferredColumnType =
  | "STRING"
  | "NUMBER"
  | "CURRENCY_VN"
  | "AREA_SQM"
  | "DATE"
  | "URL"
  | "IMAGE_URL"
  | "BOOLEAN"
  | "MIXED"
  | "EMPTY";

export interface ColumnProfile {
  columnIndex: number;
  columnLetter: string;
  rawHeader: string;
  disambiguatedHeader: string;
  inferredType: InferredColumnType;
  formulaCount: number;
  missingFormulaResultCount: number;
  hyperlinkCount: number;
  emptyCount: number;
  sampleValues: string[];
  suggestedTarget: string | "";
}

export interface WorksheetProfile {
  sheetIndex: number;
  name: string;
  state: "visible" | "hidden" | "veryHidden";
  rowCount: number;
  columnCount: number;
  detectedHeaderRow: number;
  mergedCellRanges: string[];
  embeddedImageCount: number;
  matchedPresetId: string | null;
  columns: ColumnProfile[];
}

export interface WorkbookSchemaProfile {
  profileVersion: "1.0.0";
  fileName: string;
  fileType: "XLSX" | "CSV";
  fileSizeBytes: number;
  sha256: string;
  analyzedAt: string;
  memoryMode: "IN_MEMORY" | "STREAMING_RECOMMENDED";
  embeddedImagesSummary: {
    totalCount: number;
    bySheet: Record<string, number>;
    note: "METADATA_ONLY_NO_AUTO_EXTRACT";
  };
  sheets: WorksheetProfile[];
  warnings: string[];
}

function colIndexToLetter(index1Based: number): string {
  let n = index1Based;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || "A";
}

function extractCellDisplayAndMeta(cell: ExcelJS.Cell): {
  text: string;
  hasFormula: boolean;
  missingFormulaResult: boolean;
  hyperlink: string | null;
} {
  const val = cell.value;
  let hasFormula = false;
  let missingFormulaResult = false;
  let hyperlink: string | null =
    typeof cell.hyperlink === "string" && cell.hyperlink.trim()
      ? cell.hyperlink.trim()
      : null;

  if (val === null || val === undefined) {
    return { text: "", hasFormula, missingFormulaResult, hyperlink };
  }

  if (typeof val === "object") {
    if ("hyperlink" in val && typeof val.hyperlink === "string") {
      hyperlink = val.hyperlink.trim();
    }
    if ("formula" in val || "sharedFormula" in val) {
      hasFormula = true;
      const res = "result" in val ? val.result : undefined;
      if (res === undefined || res === null) {
        missingFormulaResult = true;
        return { text: "", hasFormula, missingFormulaResult, hyperlink };
      }
      return {
        text: String(res).trim(),
        hasFormula,
        missingFormulaResult,
        hyperlink,
      };
    }
    if ("text" in val && typeof val.text === "string") {
      return {
        text: val.text.trim(),
        hasFormula,
        missingFormulaResult,
        hyperlink,
      };
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return {
        text: val.richText
          .map((rt) => rt.text)
          .join("")
          .trim(),
        hasFormula,
        missingFormulaResult,
        hyperlink,
      };
    }
    if (val instanceof Date) {
      return {
        text: val.toISOString(),
        hasFormula,
        missingFormulaResult,
        hyperlink,
      };
    }
  }

  return {
    text: String(val).trim(),
    hasFormula,
    missingFormulaResult,
    hyperlink,
  };
}

function inferColumnType(
  values: string[],
  header: string,
  hyperlinkCount: number,
): InferredColumnType {
  const nonEmpty = values.filter((v) => v.length > 0);
  if (nonEmpty.length === 0) return "EMPTY";

  const isImgHeader = /(image|img|ảnh|anh|hình|hinh|photo)/i.test(header);
  let urlCount = 0;
  let imgUrlCount = 0;
  let currencyCount = 0;
  let areaCount = 0;
  let numberCount = 0;
  let dateCount = 0;
  let boolCount = 0;

  for (const v of nonEmpty) {
    if (/^https?:\/\//i.test(v)) {
      urlCount++;
      if (
        /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(v) ||
        isImgHeader
      ) {
        imgUrlCount++;
      }
    } else if (/^\d+([.,]\d+)?\s*(tỷ|ty|triệu|trieu|tr|vnđ|vnd)$/i.test(v)) {
      currencyCount++;
    } else if (/^\d+([.,]\d+)?\s*(m2|m²)$/i.test(v)) {
      areaCount++;
    } else if (/^-?\d+([.,]\d+)?$/.test(v.replace(/\s+/g, ""))) {
      numberCount++;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(v) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(v)) {
      dateCount++;
    } else if (/^(true|false|có|không|yes|no)$/i.test(v)) {
      boolCount++;
    }
  }

  const total = nonEmpty.length;
  if (imgUrlCount / total >= 0.6) return "IMAGE_URL";
  if ((urlCount + hyperlinkCount) / total >= 0.6) return "URL";
  if (currencyCount / total >= 0.6) return "CURRENCY_VN";
  if (areaCount / total >= 0.6) return "AREA_SQM";
  if (numberCount / total >= 0.8) return "NUMBER";
  if (dateCount / total >= 0.7) return "DATE";
  if (boolCount / total >= 0.8) return "BOOLEAN";

  const typed =
    urlCount + currencyCount + areaCount + numberCount + dateCount + boolCount;
  if (typed > 0 && typed / total < 0.8) return "MIXED";
  return "STRING";
}

function disambiguateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw.trim() || `__col_${idx + 1}`;
    const key = base.toLocaleLowerCase("vi");
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

function detectHeaderRowIndex(ws: ExcelJS.Worksheet): number {
  const maxScan = Math.min(ws.rowCount, 15);
  let bestRow = 1;
  let bestScore = -1;

  for (let r = 1; r <= maxScan; r++) {
    const row = ws.getRow(r);
    const cellTexts: string[] = [];
    let dataLikeCount = 0;

    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cell.isMerged && cell.master && cell.master.address !== cell.address) {
        return;
      }
      const meta = extractCellDisplayAndMeta(cell);
      if (!meta.text) return;
      cellTexts.push(meta.text);
      if (
        meta.hasFormula ||
        meta.hyperlink ||
        /^-?\d+([.,]\d+)?(\s*(tỷ|ty|triệu|trieu|m2|m²))?$/i.test(meta.text)
      ) {
        dataLikeCount++;
      }
    });

    if (cellTexts.length === 0) continue;
    const suggested = suggestColumnMappings(cellTexts);
    const knownHeaderHits = Object.values(suggested).filter(Boolean).length;
    const score =
      knownHeaderHits * 10 +
      (cellTexts.length >= 2 ? cellTexts.length * 2 : cellTexts.length) -
      dataLikeCount * 4;

    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }
  return bestRow;
}

export async function analyzeWorkbook(
  fileName: string,
  buffer: Buffer,
): Promise<WorkbookSchemaProfile> {
  if (!buffer || buffer.length === 0) {
    throw new ImportParseError("IMPORT_EMPTY_FILE", "Tệp tải lên đang trống.");
  }
  if (buffer.length > MAX_IMPORT_FILE_SIZE_BYTES) {
    throw new ImportParseError(
      "IMPORT_FILE_TOO_LARGE",
      "Kích thước tệp vượt quá giới hạn cho phép (10 MB).",
    );
  }

  const ext = path.extname(fileName).toLowerCase();
  if (ext !== ".xlsx" && ext !== ".csv") {
    throw new ImportParseError(
      "IMPORT_UNSUPPORTED_FORMAT",
      "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận tệp .xlsx hoặc .csv.",
    );
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const analyzedAt = new Date().toISOString();
  const memoryMode =
    buffer.length > 5 * 1024 * 1024 ? "STREAMING_RECOMMENDED" : "IN_MEMORY";
  const warnings: string[] = [];

  if (ext === ".csv") {
    let text = buffer.toString("utf8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
    const rows = parsed.data;
    if (rows.length === 0) {
      throw new ImportParseError("IMPORT_EMPTY_FILE", "Tệp CSV không có dữ liệu.");
    }
    const rawHeaders = (rows[0] ?? []).map((h) => String(h ?? "").trim());
    const disambiguated = disambiguateHeaders(rawHeaders);
    const matchedPreset = detectPresetForHeaders(rawHeaders);
    const suggested = suggestColumnMappings(disambiguated);
    const dataRows = rows.slice(1, 201);

    const columns: ColumnProfile[] = disambiguated.map((h, idx) => {
      const vals = dataRows.map((r) => String(r[idx] ?? "").trim());
      const emptyCount = vals.filter((v) => !v).length;
      return {
        columnIndex: idx + 1,
        columnLetter: colIndexToLetter(idx + 1),
        rawHeader: rawHeaders[idx] ?? "",
        disambiguatedHeader: h,
        inferredType: inferColumnType(vals, h, 0),
        formulaCount: 0,
        missingFormulaResultCount: 0,
        hyperlinkCount: 0,
        emptyCount,
        sampleValues: vals.filter(Boolean).slice(0, 3),
        suggestedTarget: suggested[h] ?? "",
      };
    });

    return {
      profileVersion: "1.0.0",
      fileName,
      fileType: "CSV",
      fileSizeBytes: buffer.length,
      sha256,
      analyzedAt,
      memoryMode,
      embeddedImagesSummary: {
        totalCount: 0,
        bySheet: {},
        note: "METADATA_ONLY_NO_AUTO_EXTRACT",
      },
      sheets: [
        {
          sheetIndex: 0,
          name: "CSV",
          state: "visible",
          rowCount: rows.length,
          columnCount: rawHeaders.length,
          detectedHeaderRow: 1,
          mergedCellRanges: [],
          embeddedImageCount: 0,
          matchedPresetId: matchedPreset?.id ?? null,
          columns,
        },
      ],
      warnings,
    };
  }

  // XLSX analysis
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ImportParseError(
      "IMPORT_CORRUPTED_WORKBOOK",
      "Không thể đọc tệp Excel. Tệp có thể bị hỏng hoặc không đúng định dạng .xlsx.",
    );
  }

  const sheets: WorksheetProfile[] = [];
  const bySheetImages: Record<string, number> = {};
  let totalEmbeddedImages = 0;

  for (let sIdx = 0; sIdx < wb.worksheets.length; sIdx++) {
    const ws = wb.worksheets[sIdx]!;
    const state =
      ws.state === "hidden" || ws.state === "veryHidden" ? ws.state : "visible";
    const embeddedImageCount = ws.getImages().length;
    if (embeddedImageCount > 0) {
      bySheetImages[ws.name] = embeddedImageCount;
      totalEmbeddedImages += embeddedImageCount;
      warnings.push(
        `Sheet "${ws.name}" chứa ${embeddedImageCount} ảnh nhúng (chỉ ghi nhận metadata, không tự động trích xuất).`,
      );
    }

    const mergedCellRanges: string[] = Array.isArray(ws.model?.merges)
      ? [...ws.model.merges]
      : [];
    const headerRowIdx = ws.rowCount > 0 ? detectHeaderRowIndex(ws) : 1;
    const headerRow = ws.getRow(headerRowIdx);
    const colCount = Math.max(ws.columnCount, headerRow.cellCount);

    const rawHeaders: string[] = [];
    for (let c = 1; c <= colCount; c++) {
      rawHeaders.push(extractCellDisplayAndMeta(headerRow.getCell(c)).text);
    }
    const disambiguated = disambiguateHeaders(rawHeaders);
    const matchedPreset = detectPresetForHeaders(rawHeaders);
    const suggested = suggestColumnMappings(disambiguated);

    const sampleEndRow = Math.min(ws.rowCount, headerRowIdx + 200);
    const columns: ColumnProfile[] = [];

    for (let c = 1; c <= colCount; c++) {
      const vals: string[] = [];
      let formulaCount = 0;
      let missingFormulaResultCount = 0;
      let hyperlinkCount = 0;
      let emptyCount = 0;

      for (let r = headerRowIdx + 1; r <= sampleEndRow; r++) {
        const meta = extractCellDisplayAndMeta(ws.getRow(r).getCell(c));
        if (meta.hasFormula) formulaCount++;
        if (meta.missingFormulaResult) missingFormulaResultCount++;
        if (meta.hyperlink) hyperlinkCount++;
        const effectiveText = meta.text || meta.hyperlink || "";
        if (!effectiveText) emptyCount++;
        vals.push(effectiveText);
      }

      const h = disambiguated[c - 1]!;
      columns.push({
        columnIndex: c,
        columnLetter: colIndexToLetter(c),
        rawHeader: rawHeaders[c - 1] ?? "",
        disambiguatedHeader: h,
        inferredType: inferColumnType(vals, h, hyperlinkCount),
        formulaCount,
        missingFormulaResultCount,
        hyperlinkCount,
        emptyCount,
        sampleValues: vals.filter(Boolean).slice(0, 3),
        suggestedTarget: suggested[h] ?? "",
      });
    }

    sheets.push({
      sheetIndex: sIdx,
      name: ws.name,
      state,
      rowCount: ws.rowCount,
      columnCount: colCount,
      detectedHeaderRow: headerRowIdx,
      mergedCellRanges,
      embeddedImageCount,
      matchedPresetId: matchedPreset?.id ?? null,
      columns,
    });
  }

  return {
    profileVersion: "1.0.0",
    fileName,
    fileType: "XLSX",
    fileSizeBytes: buffer.length,
    sha256,
    analyzedAt,
    memoryMode,
    embeddedImagesSummary: {
      totalCount: totalEmbeddedImages,
      bySheet: bySheetImages,
      note: "METADATA_ONLY_NO_AUTO_EXTRACT",
    },
    sheets,
    warnings,
  };
}

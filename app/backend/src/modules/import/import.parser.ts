import path from "node:path";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import type { ImportTargetField, ParsedFileResult } from "./import.types.js";
import {
  applyPresetMapping,
  detectPresetForHeaders,
} from "./import.presets.js";

export const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB conservative limit

export class ImportParseError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ImportParseError";
  }
}

function normalizeHeaderKey(header: string): string {
  return header
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADER_SUGGESTION_MAP: Record<string, ImportTargetField> = {
  "tiêu đề": "title",
  "tieu de": "title",
  title: "title",
  "tên bđs": "title",
  "ten bds": "title",
  "loại giao dịch": "transactionType",
  "loai giao dich": "transactionType",
  "giao dịch": "transactionType",
  "transaction type": "transactionType",
  "loại bđs": "propertyTypeCode",
  "loai bds": "propertyTypeCode",
  "loại hình": "propertyTypeCode",
  "loai hinh": "propertyTypeCode",
  "property type": "propertyTypeCode",
  giá: "priceVnd",
  gia: "priceVnd",
  "giá bán": "priceVnd",
  "gia ban": "priceVnd",
  "giá chào": "priceVnd",
  "gia chao": "priceVnd",
  "giá thuê": "priceVnd",
  "gia thue": "priceVnd",
  price: "priceVnd",
  "diện tích": "areaSqm",
  "dien tich": "areaSqm",
  area: "areaSqm",
  "địa chỉ": "addressLine",
  "dia chi": "addressLine",
  address: "addressLine",
  "phường/xã": "ward",
  "phuong/xa": "ward",
  phường: "ward",
  phuong: "ward",
  ward: "ward",
  "quận/huyện": "district",
  "quan/huyen": "district",
  quận: "district",
  quan: "district",
  district: "district",
  "tỉnh/thành": "province",
  "tinh/thanh": "province",
  "tỉnh/thành phố": "province",
  "thành phố": "province",
  province: "province",
  "trạng thái": "availabilityStatus",
  "trang thai": "availabilityStatus",
  "trạng thái xác minh": "verificationStatus",
  "ghi chú": "notes",
  "ghi chu": "notes",
  notes: "notes",
  "link nguồn": "externalUrl",
  "đường dẫn": "externalUrl",
  url: "externalUrl",
  external_url: "externalUrl",
  "link ảnh": "imageUrls",
  "link anh": "imageUrls",
  "url ảnh": "imageUrls",
  "url anh": "imageUrls",
  "hình ảnh": "imageUrls",
  "hinh anh": "imageUrls",
  "image urls": "imageUrls",
  "image url": "imageUrls",
  image_urls: "imageUrls",
  images: "imageUrls",
};

export function suggestColumnMappings(
  headers: string[],
): Record<string, ImportTargetField | ""> {
  const matchedPreset = detectPresetForHeaders(headers);
  if (matchedPreset) {
    return applyPresetMapping(headers, matchedPreset).mappings;
  }

  const suggestions: Record<string, ImportTargetField | ""> = {};
  const usedTargets = new Set<string>();

  for (const header of headers) {
    const normalized = normalizeHeaderKey(header);
    const match = HEADER_SUGGESTION_MAP[normalized];
    if (match && !usedTargets.has(match)) {
      suggestions[header] = match;
      usedTargets.add(match);
    } else {
      suggestions[header] = "";
    }
  }

  return suggestions;
}

function validateHeaders(rawHeaders: string[]): string[] {
  const headers = rawHeaders.map((h) => String(h ?? "").trim());
  if (headers.length === 0 || headers.every((h) => h === "")) {
    throw new ImportParseError(
      "IMPORT_MISSING_HEADER",
      "Tệp không có dòng tiêu đề hợp lệ.",
    );
  }
  if (headers.some((h) => h === "")) {
    throw new ImportParseError(
      "IMPORT_EMPTY_HEADER_COLUMN",
      "Tệp chứa cột tiêu đề trống. Vui lòng đặt tên cho tất cả các cột.",
    );
  }

  const seen = new Set<string>();
  for (const h of headers) {
    const key = normalizeHeaderKey(h);
    if (seen.has(key)) {
      throw new ImportParseError(
        "IMPORT_DUPLICATE_HEADER",
        `Tên cột bị trùng lặp: "${h}". Vui lòng đảm bảo mỗi cột có tên duy nhất.`,
      );
    }
    seen.add(key);
  }

  return headers;
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if ("text" in val && typeof val.text === "string") return val.text.trim();
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((rt) => rt.text)
        .join("")
        .trim();
    }
    if (val instanceof Date) {
      return val.toISOString();
    }
  }
  return String(val).trim();
}

function detectHeaderRowIndex(worksheet: ExcelJS.Worksheet): number {
  const maxScan = Math.min(worksheet.rowCount, 15);
  let bestRow = 1;
  let bestScore = -1;

  for (let r = 1; r <= maxScan; r++) {
    const row = worksheet.getRow(r);
    const cells: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell) => {
      const s = cellToString(cell.value);
      if (s) cells.push(s);
    });
    if (cells.length < 2) continue;

    let aliasHits = 0;
    for (const c of cells) {
      if (HEADER_SUGGESTION_MAP[normalizeHeaderKey(c)]) {
        aliasHits += 1;
      }
    }
    const score = aliasHits * 10 + cells.length;
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }
  return bestRow;
}

export async function parseImportFile(
  fileName: string,
  buffer: Buffer,
  options?: { sheetName?: string; headerRow?: number },
): Promise<ParsedFileResult> {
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

  if (ext === ".xlsx") {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new ImportParseError(
        "IMPORT_CORRUPTED_WORKBOOK",
        "Không thể đọc tệp Excel. Tệp có thể bị hỏng hoặc không đúng định dạng .xlsx.",
      );
    }

    const availableSheets = workbook.worksheets.map((ws) => ({
      name: ws.name,
      rowCount: ws.rowCount,
      columnCount: ws.columnCount,
    }));

    const worksheet = options?.sheetName
      ? workbook.getWorksheet(options.sheetName)
      : (workbook.worksheets.find((ws) => ws.rowCount > 0) ??
        workbook.worksheets[0]);
    if (!worksheet || worksheet.rowCount === 0) {
      throw new ImportParseError(
        "IMPORT_EMPTY_FILE",
        "Tệp Excel không có dữ liệu.",
      );
    }

    const headerRowIndex =
      options?.headerRow && options.headerRow >= 1
        ? options.headerRow
        : detectHeaderRowIndex(worksheet);
    const headerRow = worksheet.getRow(headerRowIndex);
    const rawHeaders: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      rawHeaders[colNumber - 1] = cellToString(cell.value);
    });
    const headers = validateHeaders(rawHeaders);

    const rows: ParsedFileResult["rows"] = [];
    for (let r = headerRowIndex + 1; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const raw: Record<string, string> = {};
      let hasAnyValue = false;
      for (let c = 0; c < headers.length; c++) {
        const val = cellToString(row.getCell(c + 1).value);
        raw[headers[c]!] = val;
        if (val !== "") hasAnyValue = true;
      }
      if (hasAnyValue) {
        rows.push({ rowNumber: r, raw });
      }
    }

    if (rows.length === 0) {
      throw new ImportParseError(
        "IMPORT_NO_DATA_ROWS",
        "Tệp Excel không có dòng dữ liệu nào.",
      );
    }

    return {
      fileName,
      fileType: "XLSX",
      headers,
      rows,
      suggestedMappings: suggestColumnMappings(headers),
      selectedSheet: worksheet.name,
      availableSheets,
      detectedHeaderRow: headerRowIndex,
    };
  }

  // CSV parsing
  let text = buffer.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  if (text.trim() === "") {
    throw new ImportParseError("IMPORT_EMPTY_FILE", "Tệp CSV đang trống.");
  }

  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: "greedy",
  });

  const fatalErrors = (parsed.errors ?? []).filter(
    (e) => e.code !== "UndetectableDelimiter",
  );
  if (fatalErrors.length > 0) {
    const firstErr = fatalErrors[0]!;
    throw new ImportParseError(
      "IMPORT_MALFORMED_CSV",
      `Tệp CSV bị lỗi cú pháp tại dòng ${(firstErr.row ?? 0) + 1}: ${firstErr.message}`,
    );
  }

  const allRows = parsed.data;
  if (!allRows || allRows.length === 0) {
    throw new ImportParseError(
      "IMPORT_EMPTY_FILE",
      "Tệp CSV không có dữ liệu.",
    );
  }

  const headers = validateHeaders(allRows[0]!);
  const rows: ParsedFileResult["rows"] = [];

  for (let i = 1; i < allRows.length; i++) {
    const cells = allRows[i]!;
    if (cells.length > headers.length) {
      throw new ImportParseError(
        "IMPORT_MALFORMED_CSV",
        `Dòng ${i + 1} có số cột (${cells.length}) vượt quá số cột tiêu đề (${headers.length}).`,
      );
    }
    const raw: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headers.length; c++) {
      const val = String(cells[c] ?? "").trim();
      raw[headers[c]!] = val;
      if (val !== "") hasAnyValue = true;
    }
    if (hasAnyValue) {
      rows.push({ rowNumber: i + 1, raw });
    }
  }

  if (rows.length === 0) {
    throw new ImportParseError(
      "IMPORT_NO_DATA_ROWS",
      "Tệp CSV không có dòng dữ liệu nào.",
    );
  }

  return {
    fileName,
    fileType: "CSV",
    headers,
    rows,
    suggestedMappings: suggestColumnMappings(headers),
  };
}

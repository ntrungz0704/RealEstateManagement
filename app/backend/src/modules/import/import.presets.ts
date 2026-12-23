import type { ImportTargetField } from "./import.types.js";

export interface ImportPresetDefinition {
  id: string;
  version: string;
  label: string;
  requiredColumns: string[];
  columnMappings: Record<string, ImportTargetField | "">;
}

export const PRESET_METADATA_CUSTOM_FIELD_LABELS: Record<string, string> = {
  legacy_crm_code: "Mã CRM cũ",
  source_code: "Mã nguồn",
  floor_area_sqm: "Diện tích sàn (m2)",
  frontage_m: "Mặt tiền (m)",
  depth_m: "Chiều sâu (m)",
  floors: "Số tầng",
  bedrooms: "Phòng ngủ",
  bathrooms: "WC",
  source_tags: "Tags nguồn",
  source_category: "Loại nguồn",
  owner_manager_info: "Người quản lý",
  commission_info: "Trích thưởng",
  listed_at_raw: "Thời gian niêm yết",
  street_number: "Số nhà",
  street_name: "Đường",
  scraped_at: "Thời điểm quét",
};

export const THIENKHOI_29COL_PRESET: ImportPresetDefinition = {
  id: "thienkhoi-29col-v1",
  version: "1.0.0",
  label: "Thiên Khôi CSV (29 cột — v1)",
  requiredColumns: ["Mã nguồn Thiên Khôi", "Tiêu đề"],
  columnMappings: {
    "Mã CRM": "custom:legacy_crm_code",
    "Mã nguồn Thiên Khôi": "custom:source_code",
    "Tiêu đề": "title",
    "Loại giao dịch": "transactionType",
    "Loại BĐS": "propertyTypeCode",
    "Giá chào": "priceVnd",
    "Đơn giá / m2": "",
    "Diện tích đất": "areaSqm",
    "Diện tích sàn": "custom:floor_area_sqm",
    "Mặt tiền": "custom:frontage_m",
    "Chiều sâu": "custom:depth_m",
    "Số tầng": "custom:floors",
    "Phòng ngủ": "custom:bedrooms",
    WC: "custom:bathrooms",
    "Trạng thái": "availabilityStatus",
    "Tags nguồn": "custom:source_tags",
    "Loại nguồn": "custom:source_category",
    "Người quản lý": "custom:owner_manager_info",
    "Trích thưởng": "custom:commission_info",
    "Thời gian niêm yết": "custom:listed_at_raw",
    "Tỉnh/thành": "province",
    "Phường/xã": "ward",
    "Khu vực": "district",
    "Số nhà": "custom:street_number",
    Đường: "custom:street_name",
    "Địa chỉ chi tiết": "addressLine",
    "Pháp lý / Đặc điểm / Ghi chú (Chi tiết)": "notes",
    "URL nguồn": "externalUrl",
    "Thời điểm quét": "custom:scraped_at",
  },
};

export const EXTENSION_24COL_PRESET: ImportPresetDefinition = {
  id: "extension-24col-v1",
  version: "1.0.0",
  label: "Extension AutoScan Excel (24 cột — v1)",
  requiredColumns: ["Tiêu đề", "Link nguồn", "Trích thưởng"],
  columnMappings: {
    "Tiêu đề": "title",
    "Loại giao dịch": "transactionType",
    "Loại hình": "propertyTypeCode",
    "Giá bán": "priceVnd",
    "Đơn giá / m2": "",
    "Diện tích": "areaSqm",
    "Mặt tiền (m)": "custom:frontage_m",
    "Chiều sâu (m)": "custom:depth_m",
    "Số tầng": "custom:floors",
    "Phòng ngủ": "custom:bedrooms",
    WC: "custom:bathrooms",
    "Pháp lý": "custom:source_tags",
    "Trích thưởng": "custom:commission_info",
    "Đầu chủ": "custom:owner_manager_info",
    "SĐT Đầu chủ": "custom:source_category",
    "Địa chỉ": "addressLine",
    "Phường/Xã": "ward",
    "Quận/Huyện": "district",
    "Tỉnh/Thành": "province",
    "Ghi chú": "notes",
    "Link nguồn": "externalUrl",
    "Link ảnh": "imageUrls",
    "Mã nguồn": "custom:source_code",
    "Thời điểm quét": "custom:scraped_at",
  },
};

export const IMPORT_PRESETS: Record<string, ImportPresetDefinition> = {
  [THIENKHOI_29COL_PRESET.id]: THIENKHOI_29COL_PRESET,
  [EXTENSION_24COL_PRESET.id]: EXTENSION_24COL_PRESET,
};

export function stripBom(header: string): string {
  return header.replace(/^\uFEFF/, "").trim();
}

export function detectPresetForHeaders(
  headers: string[],
): ImportPresetDefinition | null {
  const normalizedSet = new Set(headers.map(stripBom));
  for (const preset of Object.values(IMPORT_PRESETS)) {
    const hasAllRequired = preset.requiredColumns.every((col) =>
      normalizedSet.has(col),
    );
    if (hasAllRequired) {
      return preset;
    }
  }
  return null;
}

export function applyPresetMapping(
  headers: string[],
  preset: ImportPresetDefinition,
): {
  mappings: Record<string, ImportTargetField | "">;
  missingRequired: string[];
  unknownColumns: string[];
} {
  const mappings: Record<string, ImportTargetField | ""> = {};
  const unknownColumns: string[] = [];
  const normalizedSet = new Set<string>();

  for (const rawHeader of headers) {
    const clean = stripBom(rawHeader);
    normalizedSet.add(clean);
    if (clean in preset.columnMappings) {
      mappings[rawHeader] = preset.columnMappings[clean]!;
    } else {
      mappings[rawHeader] = "";
      unknownColumns.push(clean);
    }
  }

  const missingRequired = preset.requiredColumns.filter(
    (col) => !normalizedSet.has(col),
  );

  return { mappings, missingRequired, unknownColumns };
}

export const DEFAULT_IMPORT_CHUNK_SIZE = 200;

export interface ChunkExecutionResult<TItemResult> {
  chunkIndex: number;
  startRow: number;
  endRow: number;
  status: "COMMITTED" | "FAILED" | "CANCELLED";
  items: TItemResult[];
  errorMessage?: string;
}

export async function processInChunks<TInput, TItemResult>(
  rows: TInput[],
  chunkSize: number,
  handler: (chunk: TInput[], chunkIndex: number) => Promise<TItemResult[]>,
  options?: { signal?: AbortSignal },
): Promise<ChunkExecutionResult<TItemResult>[]> {
  const safeChunkSize = Math.max(1, chunkSize);
  const results: ChunkExecutionResult<TItemResult>[] = [];

  for (let i = 0; i < rows.length; i += safeChunkSize) {
    const chunkIndex = Math.floor(i / safeChunkSize);
    const chunk = rows.slice(i, i + safeChunkSize);
    if (options?.signal?.aborted) {
      results.push({
        chunkIndex,
        startRow: i + 1,
        endRow: i + chunk.length,
        status: "CANCELLED",
        items: [],
      });
      continue;
    }

    try {
      const items = await handler(chunk, chunkIndex);
      results.push({
        chunkIndex,
        startRow: i + 1,
        endRow: i + chunk.length,
        status: "COMMITTED",
        items,
      });
    } catch (err) {
      results.push({
        chunkIndex,
        startRow: i + 1,
        endRow: i + chunk.length,
        status: "FAILED",
        items: [],
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return results;
}

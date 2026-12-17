async function jsonPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    ok: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (!res.ok || !json.ok || json.data === undefined) {
    throw new Error(json.error?.message || "Yêu cầu thất bại.");
  }
  return json.data;
}

export interface ParsedImportResponse {
  uploadId: string;
  fileName: string;
  fileType: "XLSX" | "CSV";
  headers: string[];
  totalRows: number;
  suggestedMappings: Record<string, string>;
}

export interface RowValidationError {
  rowNumber: number;
  sourceColumn: string;
  targetField: string;
  originalValue: string;
  message: string;
}

export interface PreviewRow {
  rowNumber: number;
  status: "VALID" | "INVALID" | "WARNING";
  raw: Record<string, string>;
  normalized: {
    title: string;
    transactionType: "SALE" | "RENT";
    propertyTypeCode: string;
    priceVnd: number | null;
    areaSqm: number | null;
    district: string | null;
    province: string | null;
  } | null;
  errors: RowValidationError[];
  warnings: string[];
}

export interface ImportPreviewResponse {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  warningCount: number;
  rows: PreviewRow[];
  errors: RowValidationError[];
}

export interface ImportExecutionResponse {
  crawlJobId: string;
  sourceId: string;
  fileName: string;
  status: "SUCCESS" | "PARTIAL" | "FAILED";
  totalItems: number;
  successCount: number;
  autoMergedCount: number;
  pendingDuplicateCount: number;
  errorCount: number;
  errors: RowValidationError[];
  createdPropertyIds: string[];
}

export async function parseImportFileApi(
  file: File,
): Promise<ParsedImportResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/api/v1/import/parse", {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  const json = (await res.json()) as {
    ok: boolean;
    data?: ParsedImportResponse;
    error?: { message?: string };
  };
  if (!res.ok || !json.ok || !json.data) {
    throw new Error(json.error?.message || "Không thể đọc tệp import.");
  }
  return json.data;
}

export async function previewImportApi(
  uploadId: string,
  mappings: Record<string, string>,
  defaultPropertyTypeCode?: string,
): Promise<ImportPreviewResponse> {
  return jsonPost<ImportPreviewResponse>("/api/v1/import/preview", {
    uploadId,
    mappings,
    defaultPropertyTypeCode,
  });
}

export async function executeImportApi(
  uploadId: string,
  sourceId: string,
  mappings: Record<string, string>,
  defaultPropertyTypeCode?: string,
): Promise<ImportExecutionResponse> {
  return jsonPost<ImportExecutionResponse>("/api/v1/import/execute", {
    uploadId,
    sourceId,
    mappings,
    defaultPropertyTypeCode,
  });
}

export async function downloadErrorReportApi(
  errors: RowValidationError[],
): Promise<Blob> {
  const res = await fetch("/api/v1/import/error-report", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ errors }),
  });
  if (!res.ok) {
    throw new Error("Không thể tải xuống báo cáo lỗi.");
  }
  return res.blob();
}

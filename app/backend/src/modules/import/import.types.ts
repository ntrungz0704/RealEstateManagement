export class ImportHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ImportHttpError";
  }
}

export type ImportTargetField =
  | "title"
  | "transactionType"
  | "propertyTypeCode"
  | "priceVnd"
  | "areaSqm"
  | "addressLine"
  | "ward"
  | "district"
  | "province"
  | "availabilityStatus"
  | "verificationStatus"
  | "notes"
  | "externalUrl"
  | "imageUrls"
  | `custom:${string}`;

export interface SheetSummary {
  name: string;
  rowCount: number;
  columnCount: number;
}

export interface ParsedFileResult {
  fileName: string;
  fileType: "XLSX" | "CSV";
  headers: string[];
  rows: Array<{
    rowNumber: number;
    raw: Record<string, string>;
  }>;
  suggestedMappings: Record<string, ImportTargetField | "">;
  selectedSheet?: string;
  availableSheets?: SheetSummary[];
  detectedHeaderRow?: number;
}

export interface RowValidationError {
  rowNumber: number;
  sourceColumn: string;
  targetField: string;
  originalValue: string;
  message: string;
}

export interface NormalizedPropertyPayload {
  title: string;
  transactionType: "SALE" | "RENT";
  propertyTypeCode: string;
  priceVnd: number | null;
  areaSqm: number | null;
  addressLine: string | null;
  ward: string | null;
  district: string | null;
  province: string | null;
  availabilityStatus:
    | "NEWLY_COLLECTED"
    | "FOR_SALE"
    | "FOR_RENT"
    | "ON_HOLD"
    | "TRANSACTED"
    | "UNAVAILABLE";
  verificationStatus:
    "UNVERIFIED" | "IN_PROGRESS" | "VERIFIED" | "NEEDS_REVERIFICATION";
  notes: string | null;
  externalUrl: string | null;
  imageUrls?: string[];
  customFields: Array<{
    fieldKey: string;
    fieldLabel: string;
    fieldValue: string;
    valueType: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "SELECT";
  }>;
}

export interface PreviewRowResult {
  rowNumber: number;
  status: "VALID" | "INVALID" | "WARNING";
  raw: Record<string, string>;
  normalized: NormalizedPropertyPayload | null;
  errors: RowValidationError[];
  warnings: string[];
}

export interface ImportPreviewResult {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  warningCount: number;
  rows: PreviewRowResult[];
  errors: RowValidationError[];
}

export type DuplicateDecision =
  | { decision: "NEW" }
  | { decision: "AUTO_MERGED"; matchedPropertyId: string }
  | {
      decision: "PENDING_REVIEW";
      candidatePropertyId?: string;
      score?: number;
      tier?: "MEDIUM";
      signals?: string[];
      reason?: string;
    };

export interface DuplicateDecisionProvider {
  evaluate(
    normalized: NormalizedPropertyPayload,
    sourceId: string,
  ): Promise<DuplicateDecision>;
}

export const defaultDuplicateDecisionProvider: DuplicateDecisionProvider = {
  async evaluate() {
    return {
      decision: "PENDING_REVIEW",
      reason:
        "Chức năng kiểm tra trùng lặp (PBI-010) chưa được kích hoạt; bản ghi được chuyển sang chờ duyệt.",
    };
  },
};

export interface ImportExecutionOptions {
  chunkSize?: number;
  resumeFromRow?: number;
  batchKey?: string;
  signal?: AbortSignal;
}

export interface ImportChunkSummary {
  chunkIndex: number;
  startRow: number;
  endRow: number;
  status: "COMMITTED" | "FAILED" | "CANCELLED";
  processedCount: number;
  errorMessage?: string;
}

export interface ImportExecutionSummary {
  crawlJobId: string;
  batchKey: string;
  sourceId: string;
  fileName: string;
  status: "SUCCESS" | "PARTIAL" | "FAILED";
  totalItems: number;
  successCount: number;
  autoMergedCount: number;
  pendingDuplicateCount: number;
  skippedExistingCount: number;
  errorCount: number;
  errors: RowValidationError[];
  createdPropertyIds: string[];
  chunkSummaries: ImportChunkSummary[];
}

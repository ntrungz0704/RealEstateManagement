import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  crawlJobs,
  crawlResults,
  properties,
  propertyFeatures,
  propertySources,
  sourceRecords,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import { DEFAULT_PROPERTY_TYPES } from "../property/propertyTypeConfig.js";
import type { PropertyService } from "../property/property.service.js";
import { PropertyImageService } from "../property/propertyImage.service.js";
import { duplicateCandidates } from "../duplicate/duplicate.schema.js";
import { mapAndNormalizeRow } from "./import.normalizer.js";
import {
  DEFAULT_IMPORT_CHUNK_SIZE,
  processInChunks,
} from "./import.presets.js";
import {
  defaultDuplicateDecisionProvider,
  ImportHttpError,
  type DuplicateDecisionProvider,
  type ImportChunkSummary,
  type ImportExecutionOptions,
  type ImportExecutionSummary,
  type ImportPreviewResult,
  type ImportTargetField,
  type ParsedFileResult,
  type PreviewRowResult,
  type RowValidationError,
} from "./import.types.js";

const ALLOWED_TARGET_FIELDS = new Set<string>([
  "title",
  "transactionType",
  "propertyTypeCode",
  "priceVnd",
  "areaSqm",
  "addressLine",
  "ward",
  "district",
  "province",
  "availabilityStatus",
  "verificationStatus",
  "notes",
  "externalUrl",
  "imageUrls",
]);

export function validateColumnMappings(
  mappings: Record<string, ImportTargetField | "">,
): void {
  const usedTargets = new Set<string>();
  let hasTitle = false;

  for (const [, target] of Object.entries(mappings)) {
    if (!target) continue;
    const isCustom = target.startsWith("custom:") && target.length > 7;
    if (!ALLOWED_TARGET_FIELDS.has(target) && !isCustom) {
      throw new ImportHttpError(
        400,
        "IMPORT_INVALID_MAPPING",
        `Trường đích không hợp lệ: "${target}".`,
      );
    }
    if (usedTargets.has(target)) {
      throw new ImportHttpError(
        400,
        "IMPORT_DUPLICATE_MAPPING",
        `Trường đích "${target}" bị ánh xạ nhiều lần.`,
      );
    }
    usedTargets.add(target);
    if (target === "title") {
      hasTitle = true;
    }
  }

  if (!hasTitle) {
    throw new ImportHttpError(
      400,
      "IMPORT_MISSING_TITLE_MAPPING",
      "Bắt buộc phải ánh xạ cột Tiêu đề (Title).",
    );
  }
}

export function escapeCsvCell(value: string): string {
  const str = String(value ?? "");
  // Prevent spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateErrorReportCsv(errors: RowValidationError[]): string {
  const header = [
    "Dòng gốc",
    "Cột nguồn",
    "Trường đích",
    "Giá trị gốc",
    "Thông báo lỗi",
  ].join(",");

  const lines = errors.map((err) =>
    [
      String(err.rowNumber),
      escapeCsvCell(err.sourceColumn),
      escapeCsvCell(err.targetField),
      escapeCsvCell(err.originalValue),
      escapeCsvCell(err.message),
    ].join(","),
  );

  return "\uFEFF" + [header, ...lines].join("\r\n");
}

export class ImportService {
  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly propertyService: PropertyService,
    private readonly duplicateProvider: DuplicateDecisionProvider = defaultDuplicateDecisionProvider,
  ) {}

  previewImport(
    parsed: ParsedFileResult,
    mappings: Record<string, ImportTargetField | "">,
    defaultPropertyTypeCode = "TOWNHOUSE",
  ): ImportPreviewResult {
    validateColumnMappings(mappings);

    const rows: PreviewRowResult[] = [];
    const allErrors: RowValidationError[] = [];
    let validCount = 0;
    let invalidCount = 0;
    const warningCount = 0;

    for (const row of parsed.rows) {
      const { normalized, errors } = mapAndNormalizeRow(
        row.rowNumber,
        row.raw,
        mappings,
        DEFAULT_PROPERTY_TYPES,
        defaultPropertyTypeCode,
      );

      if (errors.length > 0 || !normalized) {
        invalidCount++;
        allErrors.push(...errors);
        rows.push({
          rowNumber: row.rowNumber,
          status: "INVALID",
          raw: row.raw,
          normalized: null,
          errors,
          warnings: [],
        });
      } else {
        validCount++;
        rows.push({
          rowNumber: row.rowNumber,
          status: "VALID",
          raw: row.raw,
          normalized,
          errors: [],
          warnings: [],
        });
      }
    }

    return {
      totalRows: parsed.rows.length,
      validCount,
      invalidCount,
      warningCount,
      rows,
      errors: allErrors,
    };
  }

  private async hasExistingSourceCode(
    sourceId: string,
    sourceCode: string,
  ): Promise<boolean> {
    const rows = await this.db
      .select({ propertyId: propertyFeatures.propertyId })
      .from(propertyFeatures)
      .innerJoin(properties, eq(propertyFeatures.propertyId, properties.id))
      .where(
        and(
          eq(properties.sourceId, sourceId),
          eq(propertyFeatures.fieldKey, "source_code"),
          eq(propertyFeatures.fieldValue, sourceCode),
          isNull(properties.deletedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async executeImport(
    parsed: ParsedFileResult,
    sourceId: string,
    mappings: Record<string, ImportTargetField | "">,
    defaultPropertyTypeCode = "TOWNHOUSE",
    options?: ImportExecutionOptions,
  ): Promise<ImportExecutionSummary> {
    validateColumnMappings(mappings);

    // 1. Validate Source Profile exists, is active, and is not soft-deleted (DEF-04)
    const [source] = await this.db
      .select()
      .from(propertySources)
      .where(
        and(
          eq(propertySources.id, sourceId),
          isNull(propertySources.deletedAt),
          eq(propertySources.isActive, true),
        ),
      )
      .limit(1);

    if (!source) {
      throw new ImportHttpError(
        400,
        "SOURCE_INACTIVE_OR_NOT_FOUND",
        "Nguồn hàng không tồn tại, đã bị xóa hoặc đang ngừng hoạt động.",
      );
    }

    // 2. Create CrawlJob (Batch Identity)
    const jobId = crypto.randomUUID();
    const batchKey = options?.batchKey ?? jobId;
    const chunkSize =
      options?.chunkSize ??
      (parsed.rows.length > DEFAULT_IMPORT_CHUNK_SIZE
        ? DEFAULT_IMPORT_CHUNK_SIZE
        : 1);
    const resumeFromRow = options?.resumeFromRow ?? 1;
    const startedAt = new Date().toISOString();

    await this.db.insert(crawlJobs).values({
      id: jobId,
      sourceId,
      jobType: "EXCEL_IMPORT",
      status: "RUNNING",
      fileName: parsed.fileName,
      totalItems: parsed.rows.length,
      successCount: 0,
      autoMergedCount: 0,
      pendingDuplicateCount: 0,
      errorCount: 0,
      startedAt,
    });

    let successCount = 0;
    let autoMergedCount = 0;
    let pendingDuplicateCount = 0;
    let skippedExistingCount = 0;
    let errorCount = 0;
    const errors: RowValidationError[] = [];
    const createdPropertyIds: string[] = [];
    const seenSourceCodesInBatch = new Set<string>();

    const rowsToProcess = parsed.rows.filter(
      (r) => r.rowNumber >= resumeFromRow,
    );

    // 3. Process in chunks with per-chunk DB transaction (OD-10A-01)
    const rawChunkResults = await processInChunks(
      rowsToProcess,
      chunkSize,
      async (chunk) => {
        const chunkCreatedIds: string[] = [];
        const chunkSeenCodes: string[] = [];
        const chunkErrors: RowValidationError[] = [];
        let chunkSuccess = 0;
        let chunkAutoMerged = 0;
        let chunkPending = 0;
        let chunkSkipped = 0;
        let chunkErrorCount = 0;

        await withDbTransaction(this.db, async () => {
          for (const row of chunk) {
            const now = new Date().toISOString();
            const { normalized, errors: rowErrors } = mapAndNormalizeRow(
              row.rowNumber,
              row.raw,
              mappings,
              DEFAULT_PROPERTY_TYPES,
              defaultPropertyTypeCode,
            );

            if (rowErrors.length > 0 || !normalized) {
              chunkErrorCount++;
              chunkErrors.push(...rowErrors);
              const combinedMsg = rowErrors.map((e) => e.message).join("; ");
              await this.db.insert(crawlResults).values({
                id: crypto.randomUUID(),
                crawlJobId: jobId,
                sourceRecordId: null,
                rowNumber: row.rowNumber,
                status: "FAILED",
                errorMessage: combinedMsg,
                createdAt: now,
              });
              continue;
            }

            // OD-10A-02: Existing source_code default SKIP (no overwrite)
            const sourceCodeField = normalized.customFields.find(
              (cf) =>
                cf.fieldKey === "source_code" && cf.fieldValue.trim() !== "",
            );
            const sourceCode = sourceCodeField?.fieldValue.trim() ?? null;
            if (
              sourceCode &&
              (seenSourceCodesInBatch.has(sourceCode) ||
                chunkSeenCodes.includes(sourceCode) ||
                (await this.hasExistingSourceCode(sourceId, sourceCode)))
            ) {
              chunkSkipped++;
              await this.db.insert(crawlResults).values({
                id: crypto.randomUUID(),
                crawlJobId: jobId,
                sourceRecordId: null,
                rowNumber: row.rowNumber,
                status: "SKIPPED_EXISTING",
                errorMessage: `Bỏ qua vì mã nguồn "${sourceCode}" đã tồn tại (OD-10A-02).`,
                createdAt: now,
              });
              continue;
            }

            const decision = await this.duplicateProvider.evaluate(
              normalized,
              sourceId,
            );
            const sourceRecordId = crypto.randomUUID();

            if (decision.decision === "NEW") {
              const created =
                await this.propertyService.createPropertyInCurrentTx({
                  title: normalized.title,
                  transactionType: normalized.transactionType,
                  propertyTypeCode: normalized.propertyTypeCode,
                  priceVnd: normalized.priceVnd,
                  areaSqm: normalized.areaSqm,
                  location: {
                    fullAddress: normalized.addressLine,
                    ward: normalized.ward,
                    district: normalized.district,
                    province: normalized.province,
                  },
                  availabilityStatus: normalized.availabilityStatus,
                  verificationStatus: normalized.verificationStatus,
                  notes: normalized.notes ?? undefined,
                  sourceId,
                  customFields: normalized.customFields.map((cf) => ({
                    fieldKey: cf.fieldKey,
                    fieldLabel: cf.fieldLabel,
                    fieldValue: cf.fieldValue,
                    valueType: cf.valueType,
                  })),
                });

              await this.db.insert(sourceRecords).values({
                id: sourceRecordId,
                sourceId,
                propertyId: created.id,
                externalUrl: normalized.externalUrl,
                rawPayload: JSON.stringify(row.raw),
                normalizedPayload: JSON.stringify(normalized),
                status: "LINKED",
                createdAt: now,
                updatedAt: now,
              });

              if (normalized.imageUrls && normalized.imageUrls.length > 0) {
                const imgSvc = new PropertyImageService(this.db);
                await imgSvc
                  .registerDiscoveredImages({
                    propertyId: created.id,
                    sourceId,
                    sourceRecordId,
                    sourceListingUrl: normalized.externalUrl ?? "",
                    imageUrls: normalized.imageUrls,
                    extractionMethod: "EXCEL_CSV_IMPORT",
                  })
                  .catch((err: unknown) => {
                    // Non-blocking: image discovery failure must never roll back Property import.
                    // Emit structured, sanitized diagnostic without URLs, credentials, or PII.
                    const errorName =
                      err instanceof Error ? err.name : "UnknownError";
                    const errorCode =
                      typeof err === "object" &&
                      err !== null &&
                      "code" in err &&
                      typeof (err as { code?: unknown }).code === "string"
                        ? (err as { code: string }).code
                        : "IMAGE_DISCOVERY_PERSIST_FAILED";
                    console.warn(
                      JSON.stringify({
                        event: "IMPORT_IMAGE_DISCOVERY_FAILED",
                        crawlJobId: jobId,
                        propertyId: created.id,
                        sourceId,
                        sourceRecordId,
                        rowNumber: row.rowNumber,
                        imageCount: normalized.imageUrls?.length ?? 0,
                        errorName,
                        errorCode,
                      }),
                    );
                  });
              }

              await this.db.insert(crawlResults).values({
                id: crypto.randomUUID(),
                crawlJobId: jobId,
                sourceRecordId,
                rowNumber: row.rowNumber,
                status: "SUCCESS",
                createdAt: now,
              });

              chunkCreatedIds.push(created.id);
              if (sourceCode) chunkSeenCodes.push(sourceCode);
              chunkSuccess++;
            } else if (decision.decision === "AUTO_MERGED") {
              const [targetProp] = await this.db
                .select({ id: properties.id })
                .from(properties)
                .where(
                  and(
                    eq(properties.id, decision.matchedPropertyId),
                    isNull(properties.deletedAt),
                  ),
                )
                .limit(1);

              if (!targetProp) {
                throw new ImportHttpError(
                  400,
                  "IMPORT_INVALID_AUTO_MERGE_TARGET",
                  `BĐS đích (${decision.matchedPropertyId}) để tự động gộp không tồn tại hoặc đã bị xóa.`,
                );
              }

              await this.db.insert(sourceRecords).values({
                id: sourceRecordId,
                sourceId,
                propertyId: decision.matchedPropertyId,
                externalUrl: normalized.externalUrl,
                rawPayload: JSON.stringify(row.raw),
                normalizedPayload: JSON.stringify(normalized),
                status: "AUTO_MERGED",
                createdAt: now,
                updatedAt: now,
              });

              await this.db.insert(crawlResults).values({
                id: crypto.randomUUID(),
                crawlJobId: jobId,
                sourceRecordId,
                rowNumber: row.rowNumber,
                status: "AUTO_MERGED",
                createdAt: now,
              });

              if (sourceCode) chunkSeenCodes.push(sourceCode);
              chunkAutoMerged++;
            } else {
              await this.db.insert(sourceRecords).values({
                id: sourceRecordId,
                sourceId,
                propertyId: null,
                externalUrl: normalized.externalUrl,
                rawPayload: JSON.stringify(row.raw),
                normalizedPayload: JSON.stringify(normalized),
                status: "PENDING_REVIEW",
                createdAt: now,
                updatedAt: now,
              });

              const crawlResultId = crypto.randomUUID();
              await this.db.insert(crawlResults).values({
                id: crawlResultId,
                crawlJobId: jobId,
                sourceRecordId,
                rowNumber: row.rowNumber,
                status: "PENDING_REVIEW",
                createdAt: now,
              });

              if (
                !decision.candidatePropertyId ||
                typeof decision.score !== "number" ||
                !Number.isFinite(decision.score) ||
                decision.tier !== "MEDIUM" ||
                !Array.isArray(decision.signals)
              ) {
                throw new ImportHttpError(
                  500,
                  "MISSING_MATCHING_EVIDENCE",
                  "Thiếu dữ liệu bằng chứng trùng lặp hợp lệ từ bộ đối chiếu.",
                );
              }
              const [targetProp] = await this.db
                .select({ id: properties.id })
                .from(properties)
                .where(
                  and(
                    eq(properties.id, decision.candidatePropertyId),
                    isNull(properties.deletedAt),
                  ),
                );
              if (!targetProp) {
                throw new ImportHttpError(
                  409,
                  "CANDIDATE_TARGET_NOT_FOUND",
                  "Bất động sản đích cho nghi vấn trùng lặp không tồn tại hoặc đã bị xóa.",
                );
              }
              const existingCand = await this.db
                .select({ id: duplicateCandidates.id })
                .from(duplicateCandidates)
                .where(
                  and(
                    eq(duplicateCandidates.sourceRecordId, sourceRecordId),
                    eq(
                      duplicateCandidates.targetPropertyId,
                      decision.candidatePropertyId,
                    ),
                    eq(duplicateCandidates.status, "PENDING_REVIEW"),
                  ),
                );
              if (existingCand.length === 0) {
                await this.db.insert(duplicateCandidates).values({
                  id: crypto.randomUUID(),
                  sourcePropertyId: null,
                  targetPropertyId: decision.candidatePropertyId,
                  sourceRecordId,
                  crawlResultId,
                  score: decision.score,
                  tier: decision.tier,
                  signalsJson: JSON.stringify(decision.signals),
                  status: "PENDING_REVIEW",
                  reason: decision.reason ?? "Nghi vấn trùng lặp từ import",
                  createdAt: now,
                  updatedAt: now,
                });
              }

              if (sourceCode) chunkSeenCodes.push(sourceCode);
              chunkPending++;
            }
          }
        });

        // Commit succeeded for this chunk — accumulate counters
        successCount += chunkSuccess;
        autoMergedCount += chunkAutoMerged;
        pendingDuplicateCount += chunkPending;
        skippedExistingCount += chunkSkipped;
        errorCount += chunkErrorCount;
        errors.push(...chunkErrors);
        createdPropertyIds.push(...chunkCreatedIds);
        for (const c of chunkSeenCodes) seenSourceCodesInBatch.add(c);

        return chunk.map((r) => r.rowNumber);
      },
      { signal: options?.signal },
    );

    const chunkSummaries: ImportChunkSummary[] = [];
    for (const cr of rawChunkResults) {
      if (cr.status === "FAILED") {
        const failedRows = rowsToProcess.slice(cr.startRow - 1, cr.endRow);
        for (const row of failedRows) {
          errorCount++;
          const msg =
            cr.errorMessage ?? "Lỗi hệ thống khi lưu lô dữ liệu (đã rollback).";
          errors.push({
            rowNumber: row.rowNumber,
            sourceColumn: "",
            targetField: "",
            originalValue: "",
            message: msg,
          });
          await this.db.insert(crawlResults).values({
            id: crypto.randomUUID(),
            crawlJobId: jobId,
            sourceRecordId: null,
            rowNumber: row.rowNumber,
            status: "FAILED",
            errorMessage: msg,
            createdAt: new Date().toISOString(),
          });
        }
      }
      chunkSummaries.push({
        chunkIndex: cr.chunkIndex,
        startRow: cr.startRow,
        endRow: cr.endRow,
        status: cr.status,
        processedCount: cr.items.length,
        errorMessage: cr.errorMessage,
      });
    }

    const totalProcessedOk =
      successCount +
      autoMergedCount +
      pendingDuplicateCount +
      skippedExistingCount;
    const finalStatus: ImportExecutionSummary["status"] =
      errorCount === 0
        ? "SUCCESS"
        : totalProcessedOk > 0
          ? "PARTIAL"
          : "FAILED";

    await this.db
      .update(crawlJobs)
      .set({
        status: finalStatus,
        successCount,
        autoMergedCount,
        pendingDuplicateCount,
        errorCount,
        finishedAt: new Date().toISOString(),
      })
      .where(eq(crawlJobs.id, jobId));

    return {
      crawlJobId: jobId,
      batchKey,
      sourceId,
      fileName: parsed.fileName,
      status: finalStatus,
      totalItems: parsed.rows.length,
      successCount,
      autoMergedCount,
      pendingDuplicateCount,
      skippedExistingCount,
      errorCount,
      errors,
      createdPropertyIds,
      chunkSummaries,
    };
  }
}

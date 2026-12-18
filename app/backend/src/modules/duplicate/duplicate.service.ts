import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import {
  properties,
  propertyHistory,
  propertyLocations,
  sourceRecords,
} from "../../core/db/schema.js";
import type {
  DuplicateDecision,
  DuplicateDecisionProvider,
  NormalizedPropertyPayload,
} from "../import/import.types.js";
import {
  duplicateCandidates,
  duplicateMergeHistory,
} from "./duplicate.schema.js";
import { evaluatePair } from "./duplicate.matcher.js";

export class DuplicateError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "DuplicateError";
  }
}

export class DuplicateService implements DuplicateDecisionProvider {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  private async getPropertyMatchingEvidence(propertyId: string): Promise<{
    externalUrl: string | null;
    areaMeasurementType: string | null;
  }> {
    const [latestSr] = await this.db
      .select({
        externalUrl: sourceRecords.externalUrl,
        normalizedPayload: sourceRecords.normalizedPayload,
      })
      .from(sourceRecords)
      .where(eq(sourceRecords.propertyId, propertyId))
      .orderBy(desc(sourceRecords.createdAt))
      .limit(1);

    let areaMeasurementType: string | null = null;
    if (latestSr?.normalizedPayload) {
      try {
        const parsed = JSON.parse(
          latestSr.normalizedPayload,
        ) as NormalizedPropertyPayload;
        const f = parsed.customFields?.find(
          (cf) =>
            cf.fieldKey === "area_measurement_type" ||
            cf.fieldKey === "areaMeasurementType",
        );
        if (typeof f?.fieldValue === "string")
          areaMeasurementType = f.fieldValue;
      } catch {
        // ignore malformed JSON
      }
    }
    return {
      externalUrl: latestSr?.externalUrl ?? null,
      areaMeasurementType,
    };
  }

  async evaluate(
    normalized: NormalizedPropertyPayload,
    _sourceId: string,
  ): Promise<DuplicateDecision> {
    const activeProps = await this.db
      .select()
      .from(properties)
      .leftJoin(
        propertyLocations,
        eq(properties.id, propertyLocations.propertyId),
      )
      .where(isNull(properties.deletedAt));

    let bestHigh: { propertyId: string; score: number } | null = null;
    let bestMedium: {
      propertyId: string;
      score: number;
      signals: string[];
      reason: string;
    } | null = null;

    for (const row of activeProps) {
      const prop = row.properties;
      const loc = row.property_locations;

      const {
        externalUrl: existingUrl,
        areaMeasurementType: existingAreaType,
      } = await this.getPropertyMatchingEvidence(prop.id);

      const areaMeasurementField = normalized.customFields?.find(
        (f) =>
          f.fieldKey === "area_measurement_type" ||
          f.fieldKey === "areaMeasurementType",
      );
      const importedAreaType =
        typeof areaMeasurementField?.fieldValue === "string"
          ? areaMeasurementField.fieldValue
          : null;

      const res = evaluatePair(
        {
          transactionType: normalized.transactionType,
          propertyTypeCode: normalized.propertyTypeCode,
          province: normalized.province ?? null,
          district: normalized.district ?? null,
          ward: normalized.ward ?? null,
          addressLine: normalized.addressLine ?? null,
          areaSqm: normalized.areaSqm ?? null,
          areaMeasurementType: importedAreaType,
          priceVnd: normalized.priceVnd ?? null,
          title: normalized.title,
          externalUrl: normalized.externalUrl ?? null,
        },
        {
          id: prop.id,
          transactionType: prop.transactionType,
          propertyTypeCode: prop.propertyTypeCode,
          province: loc?.province ?? null,
          district: loc?.district ?? null,
          ward: loc?.ward ?? null,
          addressLine: loc?.fullAddress ?? loc?.street ?? null,
          areaSqm: prop.areaSqm,
          areaMeasurementType: existingAreaType,
          priceVnd: prop.priceVnd,
          title: prop.title,
          externalUrl: existingUrl,
        },
      );

      if (res.level === "HIGH" && res.decision === "DUPLICATE") {
        if (!bestHigh || res.score > bestHigh.score) {
          bestHigh = { propertyId: prop.id, score: res.score };
        }
      } else if (
        res.level === "MEDIUM" &&
        res.decision === "POSSIBLE_DUPLICATE"
      ) {
        if (!bestMedium || res.score > bestMedium.score) {
          bestMedium = {
            propertyId: prop.id,
            score: res.score,
            signals: res.signals,
            reason: `Nghi vấn trùng lặp (điểm ${res.score}, tín hiệu: ${res.signals.join(", ")})`,
          };
        }
      }
    }

    if (bestHigh) {
      return {
        decision: "AUTO_MERGED",
        matchedPropertyId: bestHigh.propertyId,
      };
    }
    if (bestMedium) {
      return {
        decision: "PENDING_REVIEW",
        candidatePropertyId: bestMedium.propertyId,
        score: bestMedium.score,
        tier: "MEDIUM",
        signals: bestMedium.signals,
        reason: bestMedium.reason,
      };
    }
    return { decision: "NEW" };
  }

  async createCandidate(input: {
    sourcePropertyId?: string | null;
    targetPropertyId: string;
    sourceRecordId?: string | null;
    crawlResultId?: string | null;
    score: number;
    tier: "HIGH" | "MEDIUM" | "LOW";
    signals: string[];
    reason?: string | null;
  }) {
    const now = new Date().toISOString();
    const id = randomUUID();
    const [row] = await this.db
      .insert(duplicateCandidates)
      .values({
        id,
        sourcePropertyId: input.sourcePropertyId ?? null,
        targetPropertyId: input.targetPropertyId,
        sourceRecordId: input.sourceRecordId ?? null,
        crawlResultId: input.crawlResultId ?? null,
        score: input.score,
        tier: input.tier,
        signalsJson: JSON.stringify(input.signals),
        status: "PENDING_REVIEW",
        reason: input.reason ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return row;
  }

  async listCandidates(status?: string) {
    if (status) {
      return this.db
        .select()
        .from(duplicateCandidates)
        .where(eq(duplicateCandidates.status, status))
        .orderBy(desc(duplicateCandidates.createdAt));
    }
    return this.db
      .select()
      .from(duplicateCandidates)
      .orderBy(desc(duplicateCandidates.createdAt));
  }

  async dismissCandidate(candidateId: string) {
    const now = new Date().toISOString();
    const [existing] = await this.db
      .select()
      .from(duplicateCandidates)
      .where(eq(duplicateCandidates.id, candidateId));
    if (!existing) {
      throw new DuplicateError(
        "CANDIDATE_NOT_FOUND",
        "Không tìm thấy bản ghi nghi vấn trùng lặp.",
        404,
      );
    }
    if (existing.status !== "PENDING_REVIEW") {
      throw new DuplicateError(
        "INVALID_CANDIDATE_STATE",
        "Bản ghi nghi vấn đã được xử lý trước đó.",
        409,
      );
    }
    const [updated] = await this.db
      .update(duplicateCandidates)
      .set({ status: "DISMISSED", updatedAt: now })
      .where(
        and(
          eq(duplicateCandidates.id, candidateId),
          eq(duplicateCandidates.status, "PENDING_REVIEW"),
        ),
      )
      .returning();
    if (!updated) {
      throw new DuplicateError(
        "CONCURRENT_MODIFICATION",
        "Bản ghi nghi vấn vừa bị thay đổi bởi thao tác khác.",
        409,
      );
    }
    return updated;
  }

  async mergeDuplicate(input: {
    candidateId?: string | null;
    sourcePropertyId?: string | null;
    targetPropertyId: string;
  }) {
    if (
      input.sourcePropertyId &&
      input.sourcePropertyId === input.targetPropertyId
    ) {
      throw new DuplicateError(
        "SELF_MERGE_NOT_ALLOWED",
        "Không thể gộp bất động sản với chính nó.",
        400,
      );
    }

    return withDbTransaction(this.db, async () => {
      const now = new Date().toISOString();

      let candSourceRecordId: string | null = null;
      if (input.candidateId) {
        const [cand] = await this.db
          .select()
          .from(duplicateCandidates)
          .where(eq(duplicateCandidates.id, input.candidateId));
        if (!cand) {
          throw new DuplicateError(
            "CANDIDATE_NOT_FOUND",
            "Không tìm thấy bản ghi nghi vấn trùng lặp.",
            404,
          );
        }
        if (cand.status !== "PENDING_REVIEW") {
          throw new DuplicateError(
            "CANDIDATE_ALREADY_PROCESSED",
            "Bản ghi nghi vấn đã được xử lý trước đó.",
            409,
          );
        }
        if (cand.targetPropertyId !== input.targetPropertyId) {
          throw new DuplicateError(
            "CANDIDATE_TARGET_MISMATCH",
            "Bất động sản đích không khớp với bản ghi nghi vấn.",
            409,
          );
        }
        if (
          (cand.sourcePropertyId ?? null) !== (input.sourcePropertyId ?? null)
        ) {
          throw new DuplicateError(
            "CANDIDATE_SOURCE_MISMATCH",
            "Bất động sản nguồn không khớp với bản ghi nghi vấn.",
            409,
          );
        }
        candSourceRecordId = cand.sourceRecordId ?? null;
      }

      const [targetProp] = await this.db
        .select()
        .from(properties)
        .where(
          and(
            eq(properties.id, input.targetPropertyId),
            isNull(properties.deletedAt),
          ),
        );
      if (!targetProp) {
        throw new DuplicateError(
          "TARGET_PROPERTY_NOT_FOUND",
          "Không tìm thấy bất động sản đích.",
          404,
        );
      }

      let sourceProp: typeof targetProp | null = null;
      if (input.sourcePropertyId) {
        const [sp] = await this.db
          .select()
          .from(properties)
          .where(
            and(
              eq(properties.id, input.sourcePropertyId),
              isNull(properties.deletedAt),
            ),
          );
        if (!sp) {
          throw new DuplicateError(
            "SOURCE_PROPERTY_NOT_FOUND",
            "Không tìm thấy bất động sản nguồn.",
            404,
          );
        }
        sourceProp = sp;
      }

      if (sourceProp) {
        const [targetLoc] = await this.db
          .select()
          .from(propertyLocations)
          .where(eq(propertyLocations.propertyId, targetProp.id));
        const [sourceLoc] = await this.db
          .select()
          .from(propertyLocations)
          .where(eq(propertyLocations.propertyId, sourceProp.id));
        const targetEv = await this.getPropertyMatchingEvidence(targetProp.id);
        const sourceEv = await this.getPropertyMatchingEvidence(sourceProp.id);
        const reval = evaluatePair(
          {
            id: sourceProp.id,
            transactionType: sourceProp.transactionType,
            propertyTypeCode: sourceProp.propertyTypeCode,
            province: sourceLoc?.province ?? null,
            district: sourceLoc?.district ?? null,
            ward: sourceLoc?.ward ?? null,
            addressLine: sourceLoc?.fullAddress ?? sourceLoc?.street ?? null,
            areaSqm: sourceProp.areaSqm,
            areaMeasurementType: sourceEv.areaMeasurementType,
            priceVnd: sourceProp.priceVnd,
            title: sourceProp.title,
            externalUrl: sourceEv.externalUrl,
          },
          {
            id: targetProp.id,
            transactionType: targetProp.transactionType,
            propertyTypeCode: targetProp.propertyTypeCode,
            province: targetLoc?.province ?? null,
            district: targetLoc?.district ?? null,
            ward: targetLoc?.ward ?? null,
            addressLine: targetLoc?.fullAddress ?? targetLoc?.street ?? null,
            areaSqm: targetProp.areaSqm,
            areaMeasurementType: targetEv.areaMeasurementType,
            priceVnd: targetProp.priceVnd,
            title: targetProp.title,
            externalUrl: targetEv.externalUrl,
          },
        );
        if (reval.decision === "NOT_DUPLICATE") {
          throw new DuplicateError(
            "STALE_OR_CONFLICTING_CANDIDATE",
            "Bản ghi nghi vấn không còn phù hợp hoặc có xung đột dữ liệu.",
            409,
          );
        }
      }

      const previousTargetSnapshotJson = JSON.stringify(targetProp);
      const previousSourceSnapshotJson = sourceProp
        ? JSON.stringify(sourceProp)
        : null;
      const mergeOwnedMutations: Array<{
        field: "notes" | "areaSqm" | "priceVnd";
        oldValue: unknown;
        newValue: unknown;
      }> = [];

      // Verified-field protection: never overwrite VERIFIED target data with unverified source data.
      if (sourceProp && targetProp.verificationStatus !== "VERIFIED") {
        const patch: Partial<typeof targetProp> = { updatedAt: now };
        if (!targetProp.notes && sourceProp.notes) {
          patch.notes = sourceProp.notes;
          mergeOwnedMutations.push({
            field: "notes",
            oldValue: targetProp.notes,
            newValue: sourceProp.notes,
          });
        }
        if (!targetProp.areaSqm && sourceProp.areaSqm) {
          patch.areaSqm = sourceProp.areaSqm;
          mergeOwnedMutations.push({
            field: "areaSqm",
            oldValue: targetProp.areaSqm,
            newValue: sourceProp.areaSqm,
          });
        }
        if (!targetProp.priceVnd && sourceProp.priceVnd) {
          patch.priceVnd = sourceProp.priceVnd;
          mergeOwnedMutations.push({
            field: "priceVnd",
            oldValue: targetProp.priceVnd,
            newValue: sourceProp.priceVnd,
          });
        }
        if (mergeOwnedMutations.length > 0) {
          await this.db
            .update(properties)
            .set(patch)
            .where(eq(properties.id, targetProp.id));
        }
      }

      // Preserve source records by reassigning only sourceProp's source_records to targetPropertyId
      let previousSourceRecordPropertyId: string | null = null;
      const reassignedSourceRecordIds: string[] = [];
      const reassignedSourceRecords: Array<{
        id: string;
        propertyId: string | null;
        status: string;
      }> = [];
      if (sourceProp) {
        previousSourceRecordPropertyId = sourceProp.id;
        const rowsToMove = await this.db
          .select({
            id: sourceRecords.id,
            propertyId: sourceRecords.propertyId,
            status: sourceRecords.status,
          })
          .from(sourceRecords)
          .where(eq(sourceRecords.propertyId, sourceProp.id));
        for (const r of rowsToMove) {
          reassignedSourceRecordIds.push(r.id);
          reassignedSourceRecords.push({
            id: r.id,
            propertyId: r.propertyId ?? null,
            status: r.status,
          });
        }

        if (reassignedSourceRecordIds.length > 0) {
          await this.db
            .update(sourceRecords)
            .set({ propertyId: targetProp.id, updatedAt: now })
            .where(inArray(sourceRecords.id, reassignedSourceRecordIds));
        }

        await this.db
          .update(properties)
          .set({ deletedAt: now, updatedAt: now })
          .where(eq(properties.id, sourceProp.id));
      }

      if (!sourceProp && candSourceRecordId) {
        const [sr] = await this.db
          .select()
          .from(sourceRecords)
          .where(eq(sourceRecords.id, candSourceRecordId));
        if (!sr) {
          throw new DuplicateError(
            "SOURCE_RECORD_NOT_FOUND",
            "Không tìm thấy bản ghi nguồn.",
            404,
          );
        }
        if (sr.propertyId && sr.propertyId !== targetProp.id) {
          throw new DuplicateError(
            "SOURCE_RECORD_ALREADY_LINKED",
            "Bản ghi nguồn đã được gắn với bất động sản khác.",
            409,
          );
        }
        const importedPayload = JSON.parse(
          sr.normalizedPayload,
        ) as NormalizedPropertyPayload;
        const [targetLoc] = await this.db
          .select()
          .from(propertyLocations)
          .where(eq(propertyLocations.propertyId, targetProp.id));
        const targetEv = await this.getPropertyMatchingEvidence(targetProp.id);
        const importedAreaField = importedPayload.customFields?.find(
          (cf) =>
            cf.fieldKey === "area_measurement_type" ||
            cf.fieldKey === "areaMeasurementType",
        );
        const importedAreaType =
          typeof importedAreaField?.fieldValue === "string"
            ? importedAreaField.fieldValue
            : null;
        const reval = evaluatePair(
          {
            transactionType: importedPayload.transactionType,
            propertyTypeCode: importedPayload.propertyTypeCode,
            province: importedPayload.province ?? null,
            district: importedPayload.district ?? null,
            ward: importedPayload.ward ?? null,
            addressLine: importedPayload.addressLine ?? null,
            areaSqm: importedPayload.areaSqm ?? null,
            areaMeasurementType: importedAreaType,
            priceVnd: importedPayload.priceVnd ?? null,
            title: importedPayload.title,
            externalUrl: importedPayload.externalUrl ?? null,
          },
          {
            id: targetProp.id,
            transactionType: targetProp.transactionType,
            propertyTypeCode: targetProp.propertyTypeCode,
            province: targetLoc?.province ?? null,
            district: targetLoc?.district ?? null,
            ward: targetLoc?.ward ?? null,
            addressLine: targetLoc?.fullAddress ?? targetLoc?.street ?? null,
            areaSqm: targetProp.areaSqm,
            areaMeasurementType: targetEv.areaMeasurementType,
            priceVnd: targetProp.priceVnd,
            title: targetProp.title,
            externalUrl: targetEv.externalUrl,
          },
        );
        if (reval.decision === "NOT_DUPLICATE") {
          throw new DuplicateError(
            "STALE_OR_CONFLICTING_CANDIDATE",
            "Bản ghi nghi vấn không còn phù hợp hoặc có xung đột dữ liệu.",
            409,
          );
        }
        if (targetProp.verificationStatus !== "VERIFIED") {
          const patch: Partial<typeof targetProp> = { updatedAt: now };
          if (!targetProp.notes && importedPayload.notes) {
            patch.notes = importedPayload.notes;
            mergeOwnedMutations.push({
              field: "notes",
              oldValue: targetProp.notes,
              newValue: importedPayload.notes,
            });
          }
          if (!targetProp.areaSqm && importedPayload.areaSqm) {
            patch.areaSqm = importedPayload.areaSqm;
            mergeOwnedMutations.push({
              field: "areaSqm",
              oldValue: targetProp.areaSqm,
              newValue: importedPayload.areaSqm,
            });
          }
          if (!targetProp.priceVnd && importedPayload.priceVnd) {
            patch.priceVnd = importedPayload.priceVnd;
            mergeOwnedMutations.push({
              field: "priceVnd",
              oldValue: targetProp.priceVnd,
              newValue: importedPayload.priceVnd,
            });
          }
          if (mergeOwnedMutations.length > 0) {
            await this.db
              .update(properties)
              .set(patch)
              .where(eq(properties.id, targetProp.id));
          }
        }
        reassignedSourceRecordIds.push(sr.id);
        reassignedSourceRecords.push({
          id: sr.id,
          propertyId: sr.propertyId ?? null,
          status: sr.status,
        });
        await this.db
          .update(sourceRecords)
          .set({
            propertyId: targetProp.id,
            status: "IMPORTED",
            updatedAt: now,
          })
          .where(eq(sourceRecords.id, sr.id));
      }

      if (input.candidateId) {
        const [candUpdated] = await this.db
          .update(duplicateCandidates)
          .set({ status: "MERGED", updatedAt: now })
          .where(
            and(
              eq(duplicateCandidates.id, input.candidateId),
              eq(duplicateCandidates.status, "PENDING_REVIEW"),
            ),
          )
          .returning();
        if (!candUpdated) {
          throw new DuplicateError(
            "CONCURRENT_MERGE",
            "Bản ghi nghi vấn đã được gộp đồng thời.",
            409,
          );
        }
      }

      const mergeId = randomUUID();
      const [historyRow] = await this.db
        .insert(duplicateMergeHistory)
        .values({
          id: mergeId,
          candidateId: input.candidateId ?? null,
          sourcePropertyId: sourceProp?.id ?? null,
          targetPropertyId: targetProp.id,
          sourceRecordId: candSourceRecordId ?? null,
          previousTargetSnapshotJson,
          previousSourceSnapshotJson,
          previousSourceRecordPropertyId,
          reassignedSourceRecordIdsJson: JSON.stringify(
            reassignedSourceRecordIds,
          ),
          reassignedSourceRecordsJson: JSON.stringify(reassignedSourceRecords),
          mergeOwnedMutationsJson: JSON.stringify(mergeOwnedMutations),
          status: "MERGED",
          mergedAt: now,
          undoneAt: null,
          undoReason: null,
          createdAt: now,
        })
        .returning();

      await this.db.insert(propertyHistory).values({
        id: randomUUID(),
        propertyId: targetProp.id,
        fieldName: "duplicate_merge",
        oldValue: sourceProp?.id ?? null,
        newValue: mergeId,
        changeReason: `Gộp trùng lặp vào ${targetProp.code}`,
        changedAt: now,
      });

      return historyRow;
    });
  }

  async listMergeHistory() {
    return this.db
      .select()
      .from(duplicateMergeHistory)
      .orderBy(desc(duplicateMergeHistory.mergedAt));
  }

  async undoMerge(mergeId: string, reason?: string | null) {
    return withDbTransaction(this.db, async () => {
      const now = new Date().toISOString();
      const [mergeRow] = await this.db
        .select()
        .from(duplicateMergeHistory)
        .where(eq(duplicateMergeHistory.id, mergeId));

      if (!mergeRow) {
        throw new DuplicateError(
          "MERGE_HISTORY_NOT_FOUND",
          "Không tìm thấy lịch sử gộp trùng lặp.",
          404,
        );
      }
      if (mergeRow.status !== "MERGED") {
        throw new DuplicateError(
          "MERGE_ALREADY_UNDONE",
          "Lần gộp này đã được hoàn tác trước đó.",
          409,
        );
      }

      // Conflict-safe Undo: only revert merge-owned mutations that have not been superseded by post-merge edits
      const [currentTarget] = await this.db
        .select()
        .from(properties)
        .where(eq(properties.id, mergeRow.targetPropertyId));

      if (currentTarget && mergeRow.mergeOwnedMutationsJson) {
        const mutations = JSON.parse(
          mergeRow.mergeOwnedMutationsJson,
        ) as Array<{
          field: "notes" | "areaSqm" | "priceVnd";
          oldValue: unknown;
          newValue: unknown;
        }>;
        const revertPatch: Record<string, unknown> = { updatedAt: now };
        let hasRevert = false;
        for (const m of mutations) {
          if (currentTarget[m.field] !== m.newValue) {
            throw new DuplicateError(
              "UNDO_MERGE_CONFLICT",
              `Dữ liệu trường "${m.field}" đã bị chỉnh sửa sau khi gộp, không thể hoàn tác tự động.`,
              409,
            );
          }
          revertPatch[m.field] = m.oldValue;
          hasRevert = true;
        }
        if (hasRevert) {
          await this.db
            .update(properties)
            .set(revertPatch)
            .where(eq(properties.id, mergeRow.targetPropertyId));
        }
      }

      if (mergeRow.sourcePropertyId) {
        await this.db
          .update(properties)
          .set({ deletedAt: null, updatedAt: now })
          .where(eq(properties.id, mergeRow.sourcePropertyId));
      }

      if (mergeRow.reassignedSourceRecordsJson) {
        const recordsToRestore = JSON.parse(
          mergeRow.reassignedSourceRecordsJson,
        ) as Array<{
          id: string;
          propertyId: string | null;
          status: string;
        }>;
        for (const rec of recordsToRestore) {
          await this.db
            .update(sourceRecords)
            .set({
              propertyId: rec.propertyId,
              status: rec.status,
              updatedAt: now,
            })
            .where(eq(sourceRecords.id, rec.id));
        }
      } else if (mergeRow.reassignedSourceRecordIdsJson) {
        const legacyIds = JSON.parse(
          mergeRow.reassignedSourceRecordIdsJson,
        ) as string[];
        if (legacyIds.length > 0) {
          throw new DuplicateError(
            "LEGACY_MERGE_UNDO_UNSUPPORTED",
            "Bản ghi lịch sử gộp cũ không có trạng thái gốc của SourceRecord, không thể hoàn tác an toàn.",
            409,
          );
        }
      }

      if (mergeRow.candidateId) {
        await this.db
          .update(duplicateCandidates)
          .set({ status: "UNDONE", updatedAt: now })
          .where(eq(duplicateCandidates.id, mergeRow.candidateId));
      }

      const [updatedHistory] = await this.db
        .update(duplicateMergeHistory)
        .set({
          status: "UNDONE",
          undoneAt: now,
          undoReason: reason ?? null,
        })
        .where(
          and(
            eq(duplicateMergeHistory.id, mergeId),
            eq(duplicateMergeHistory.status, "MERGED"),
          ),
        )
        .returning();

      if (!updatedHistory) {
        throw new DuplicateError(
          "CONCURRENT_UNDO",
          "Lần gộp này vừa được hoàn tác đồng thời.",
          409,
        );
      }

      await this.db.insert(propertyHistory).values({
        id: randomUUID(),
        propertyId: mergeRow.targetPropertyId,
        fieldName: "duplicate_undo_merge",
        oldValue: mergeId,
        newValue: mergeRow.sourcePropertyId ?? null,
        changeReason: reason ?? "Hoàn tác gộp trùng lặp",
        changedAt: now,
      });

      return updatedHistory;
    });
  }
}

import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import { properties, propertyHistory, propertyLocations, sourceRecords } from "../../core/db/schema.js";
import type { DuplicateDecision, DuplicateDecisionProvider, NormalizedPropertyPayload } from "../import/import.types.js";
import { duplicateCandidates, duplicateMergeHistory } from "./duplicate.schema.js";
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

  async evaluate(normalized: NormalizedPropertyPayload, _sourceId: string): Promise<DuplicateDecision> {
    const activeProps = await this.db
      .select()
      .from(properties)
      .leftJoin(propertyLocations, eq(properties.id, propertyLocations.propertyId))
      .where(isNull(properties.deletedAt));

    let bestHigh: { propertyId: string; score: number } | null = null;
    let bestMedium: { propertyId: string; score: number; reason: string } | null = null;

    for (const row of activeProps) {
      const prop = row.properties;
      const loc = row.property_locations;
      const res = evaluatePair(
        {
          transactionType: normalized.transactionType,
          propertyTypeCode: normalized.propertyTypeCode,
          province: normalized.province ?? null,
          district: normalized.district ?? null,
          ward: normalized.ward ?? null,
          addressLine: normalized.addressLine ?? null,
          areaSqm: normalized.areaSqm ?? null,
          areaMeasurementType: null,
          priceVnd: normalized.priceVnd ?? null,
          title: normalized.title,
          externalUrl: null,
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
          areaMeasurementType: null,
          priceVnd: prop.priceVnd,
          title: prop.title,
          externalUrl: null,
        },
      );

      if (res.level === "HIGH" && res.decision === "DUPLICATE") {
        if (!bestHigh || res.score > bestHigh.score) {
          bestHigh = { propertyId: prop.id, score: res.score };
        }
      } else if (res.level === "MEDIUM" && res.decision === "POSSIBLE_DUPLICATE") {
        if (!bestMedium || res.score > bestMedium.score) {
          bestMedium = {
            propertyId: prop.id,
            score: res.score,
            reason: `Nghi vấn trùng lặp (điểm ${res.score}, tín hiệu: ${res.signals.join(", ")})`,
          };
        }
      }
    }

    if (bestHigh) {
      return { decision: "AUTO_MERGED", matchedPropertyId: bestHigh.propertyId };
    }
    if (bestMedium) {
      return {
        decision: "PENDING_REVIEW",
        candidatePropertyId: bestMedium.propertyId,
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
    return this.db.select().from(duplicateCandidates).orderBy(desc(duplicateCandidates.createdAt));
  }

  async dismissCandidate(candidateId: string) {
    const now = new Date().toISOString();
    const [existing] = await this.db
      .select()
      .from(duplicateCandidates)
      .where(eq(duplicateCandidates.id, candidateId));
    if (!existing) {
      throw new DuplicateError("CANDIDATE_NOT_FOUND", "Không tìm thấy bản ghi nghi vấn trùng lặp.", 404);
    }
    if (existing.status !== "PENDING_REVIEW") {
      throw new DuplicateError("INVALID_CANDIDATE_STATE", "Bản ghi nghi vấn đã được xử lý trước đó.", 409);
    }
    const [updated] = await this.db
      .update(duplicateCandidates)
      .set({ status: "DISMISSED", updatedAt: now })
      .where(and(eq(duplicateCandidates.id, candidateId), eq(duplicateCandidates.status, "PENDING_REVIEW")))
      .returning();
    if (!updated) {
      throw new DuplicateError("CONCURRENT_MODIFICATION", "Bản ghi nghi vấn vừa bị thay đổi bởi thao tác khác.", 409);
    }
    return updated;
  }

  async mergeDuplicate(input: {
    candidateId?: string | null;
    sourcePropertyId?: string | null;
    targetPropertyId: string;
  }) {
    if (input.sourcePropertyId && input.sourcePropertyId === input.targetPropertyId) {
      throw new DuplicateError("SELF_MERGE_NOT_ALLOWED", "Không thể gộp bất động sản với chính nó.", 400);
    }

    return withDbTransaction(this.db, async () => {
      const now = new Date().toISOString();

      if (input.candidateId) {
        const [cand] = await this.db
          .select()
          .from(duplicateCandidates)
          .where(eq(duplicateCandidates.id, input.candidateId));
        if (!cand) {
          throw new DuplicateError("CANDIDATE_NOT_FOUND", "Không tìm thấy bản ghi nghi vấn trùng lặp.", 404);
        }
        if (cand.status !== "PENDING_REVIEW") {
          throw new DuplicateError("CANDIDATE_ALREADY_PROCESSED", "Bản ghi nghi vấn đã được xử lý trước đó.", 409);
        }
      }

      const [targetProp] = await this.db
        .select()
        .from(properties)
        .where(and(eq(properties.id, input.targetPropertyId), isNull(properties.deletedAt)));
      if (!targetProp) {
        throw new DuplicateError("TARGET_PROPERTY_NOT_FOUND", "Không tìm thấy bất động sản đích.", 404);
      }

      let sourceProp: typeof targetProp | null = null;
      if (input.sourcePropertyId) {
        const [sp] = await this.db
          .select()
          .from(properties)
          .where(and(eq(properties.id, input.sourcePropertyId), isNull(properties.deletedAt)));
        if (!sp) {
          throw new DuplicateError("SOURCE_PROPERTY_NOT_FOUND", "Không tìm thấy bất động sản nguồn.", 404);
        }
        sourceProp = sp;
      }

      const previousTargetSnapshotJson = JSON.stringify(targetProp);
      const previousSourceSnapshotJson = sourceProp ? JSON.stringify(sourceProp) : null;

      // Verified-field protection: never overwrite VERIFIED target data with unverified source data.
      if (sourceProp && targetProp.verificationStatus !== "VERIFIED") {
        const patch: Partial<typeof targetProp> = { updatedAt: now };
        if (!targetProp.notes && sourceProp.notes) patch.notes = sourceProp.notes;
        if (!targetProp.areaSqm && sourceProp.areaSqm) patch.areaSqm = sourceProp.areaSqm;
        if (!targetProp.priceVnd && sourceProp.priceVnd) patch.priceVnd = sourceProp.priceVnd;
        await this.db.update(properties).set(patch).where(eq(properties.id, targetProp.id));
      }

      // Preserve source records by reassigning propertyId to targetPropertyId
      let previousSourceRecordPropertyId: string | null = null;
      if (sourceProp) {
        previousSourceRecordPropertyId = sourceProp.id;
        await this.db
          .update(sourceRecords)
          .set({ propertyId: targetProp.id, updatedAt: now })
          .where(eq(sourceRecords.propertyId, sourceProp.id));

        await this.db
          .update(properties)
          .set({ deletedAt: now, updatedAt: now })
          .where(eq(properties.id, sourceProp.id));
      }

      if (input.candidateId) {
        const [candUpdated] = await this.db
          .update(duplicateCandidates)
          .set({ status: "MERGED", updatedAt: now })
          .where(and(eq(duplicateCandidates.id, input.candidateId), eq(duplicateCandidates.status, "PENDING_REVIEW")))
          .returning();
        if (!candUpdated) {
          throw new DuplicateError("CONCURRENT_MERGE", "Bản ghi nghi vấn đã được gộp đồng thời.", 409);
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
          sourceRecordId: null,
          previousTargetSnapshotJson,
          previousSourceSnapshotJson,
          previousSourceRecordPropertyId,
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
    return this.db.select().from(duplicateMergeHistory).orderBy(desc(duplicateMergeHistory.mergedAt));
  }

  async undoMerge(mergeId: string, reason?: string | null) {
    return withDbTransaction(this.db, async () => {
      const now = new Date().toISOString();
      const [mergeRow] = await this.db
        .select()
        .from(duplicateMergeHistory)
        .where(eq(duplicateMergeHistory.id, mergeId));

      if (!mergeRow) {
        throw new DuplicateError("MERGE_HISTORY_NOT_FOUND", "Không tìm thấy lịch sử gộp trùng lặp.", 404);
      }
      if (mergeRow.status !== "MERGED") {
        throw new DuplicateError("MERGE_ALREADY_UNDONE", "Lần gộp này đã được hoàn tác trước đó.", 409);
      }

      const prevTarget = JSON.parse(mergeRow.previousTargetSnapshotJson);
      await this.db
        .update(properties)
        .set({
          notes: prevTarget.notes ?? "",
          areaSqm: prevTarget.areaSqm ?? null,
          priceVnd: prevTarget.priceVnd ?? null,
          updatedAt: now,
        })
        .where(eq(properties.id, mergeRow.targetPropertyId));

      if (mergeRow.sourcePropertyId) {
        await this.db
          .update(properties)
          .set({ deletedAt: null, updatedAt: now })
          .where(eq(properties.id, mergeRow.sourcePropertyId));

        if (mergeRow.previousSourceRecordPropertyId) {
          await this.db
            .update(sourceRecords)
            .set({ propertyId: mergeRow.previousSourceRecordPropertyId, updatedAt: now })
            .where(eq(sourceRecords.propertyId, mergeRow.targetPropertyId));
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
        .where(and(eq(duplicateMergeHistory.id, mergeId), eq(duplicateMergeHistory.status, "MERGED")))
        .returning();

      if (!updatedHistory) {
        throw new DuplicateError("CONCURRENT_UNDO", "Lần gộp này vừa được hoàn tác đồng thời.", 409);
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

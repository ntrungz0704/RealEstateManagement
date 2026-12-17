import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyHistory,
  propertyVerifications,
  type PropertyVerificationRow,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import { PropertyError, type VerificationStatus } from "./property.service.js";
import {
  VERIFICATION_GROUPS,
  type VerificationGroup,
} from "./verificationConstants.js";

export class VerificationError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "VerificationError";
  }
}

export interface PropertyVerificationItemDto {
  id: string;
  propertyId: string;
  verificationGroup: VerificationGroup;
  status: VerificationStatus;
  note: string;
  verifiedAt: string | null;
}

export interface PropertyVerificationSummaryDto {
  totalGroups: number;
  verifiedCount: number;
  inProgressCount: number;
  needsReverificationCount: number;
  unverifiedCount: number;
  pendingGroups: VerificationGroup[];
}

export interface PropertyVerificationDetailDto {
  propertyId: string;
  verificationStatus: VerificationStatus;
  summary: PropertyVerificationSummaryDto;
  groups: PropertyVerificationItemDto[];
}

export interface UpdateVerificationGroupInput {
  status?: VerificationStatus;
  note?: string;
  reverify?: boolean;
  changeReason?: string;
}

export interface UpdateOverallVerificationInput {
  verificationStatus: VerificationStatus;
  changeReason?: string;
}

export type PropertyHistoryWriter = (
  db: LibSQLDatabase<typeof schema>,
  entry: {
    id: string;
    propertyId: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
    changeReason: string | null;
    changedAt: string;
  },
) => Promise<void>;

const defaultHistoryWriter: PropertyHistoryWriter = async (db, entry) => {
  await db.insert(propertyHistory).values(entry);
};

function toVerificationItemDto(
  row: PropertyVerificationRow,
): PropertyVerificationItemDto {
  return {
    id: row.id,
    propertyId: row.propertyId,
    verificationGroup: row.verificationGroup as VerificationGroup,
    status: row.status as VerificationStatus,
    note: row.note,
    verifiedAt: row.verifiedAt,
  };
}

function buildVerificationDetail(
  propertyId: string,
  verificationStatus: VerificationStatus,
  rows: PropertyVerificationRow[],
): PropertyVerificationDetailDto {
  const byGroup = new Map<string, PropertyVerificationRow>(
    rows.map((r) => [r.verificationGroup, r]),
  );

  const orderedGroups: PropertyVerificationItemDto[] = [];
  let verifiedCount = 0;
  let inProgressCount = 0;
  let needsReverificationCount = 0;
  let unverifiedCount = 0;
  const pendingGroups: VerificationGroup[] = [];

  for (const group of VERIFICATION_GROUPS) {
    const row = byGroup.get(group);
    if (!row) {
      throw new VerificationError(
        "VERIFICATION_INCOMPLETE",
        500,
        `Thiếu bản ghi xác minh cho nhóm ${group}.`,
      );
    }
    const dto = toVerificationItemDto(row);
    orderedGroups.push(dto);

    switch (dto.status) {
      case "VERIFIED":
        verifiedCount++;
        break;
      case "IN_PROGRESS":
        inProgressCount++;
        pendingGroups.push(group);
        break;
      case "NEEDS_REVERIFICATION":
        needsReverificationCount++;
        pendingGroups.push(group);
        break;
      case "UNVERIFIED":
      default:
        unverifiedCount++;
        pendingGroups.push(group);
        break;
    }
  }

  return {
    propertyId,
    verificationStatus,
    summary: {
      totalGroups: VERIFICATION_GROUPS.length,
      verifiedCount,
      inProgressCount,
      needsReverificationCount,
      unverifiedCount,
      pendingGroups,
    },
    groups: orderedGroups,
  };
}

export class VerificationService {
  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly clock: () => Date = () => new Date(),
    private readonly historyWriter: PropertyHistoryWriter = defaultHistoryWriter,
  ) {}

  private async getActiveProperty(propertyId: string) {
    const rows = await this.db
      .select({
        id: properties.id,
        verificationStatus: properties.verificationStatus,
      })
      .from(properties)
      .where(and(eq(properties.id, propertyId), isNull(properties.deletedAt)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }
    return row;
  }

  private async ensureAllGroupsExistInTx(
    propertyId: string,
  ): Promise<PropertyVerificationRow[]> {
    const existingRows = await this.db
      .select()
      .from(propertyVerifications)
      .where(eq(propertyVerifications.propertyId, propertyId));

    const existingGroups = new Set(
      existingRows.map((r) => r.verificationGroup),
    );
    const missing = VERIFICATION_GROUPS.filter((g) => !existingGroups.has(g));

    if (missing.length > 0) {
      await this.db
        .insert(propertyVerifications)
        .values(
          missing.map((group) => ({
            id: crypto.randomUUID(),
            propertyId,
            verificationGroup: group,
            status: "UNVERIFIED",
            note: "",
            verifiedAt: null,
          })),
        )
        .onConflictDoNothing();

      return this.db
        .select()
        .from(propertyVerifications)
        .where(eq(propertyVerifications.propertyId, propertyId));
    }

    return existingRows;
  }

  async getPropertyVerification(
    propertyId: string,
  ): Promise<PropertyVerificationDetailDto> {
    const prop = await this.getActiveProperty(propertyId);
    const existingRows = await this.db
      .select()
      .from(propertyVerifications)
      .where(eq(propertyVerifications.propertyId, propertyId));

    if (existingRows.length >= VERIFICATION_GROUPS.length) {
      return buildVerificationDetail(
        propertyId,
        prop.verificationStatus as VerificationStatus,
        existingRows,
      );
    }

    const rows = await withDbTransaction(this.db, async () => {
      await this.getActiveProperty(propertyId);
      return this.ensureAllGroupsExistInTx(propertyId);
    });

    return buildVerificationDetail(
      propertyId,
      prop.verificationStatus as VerificationStatus,
      rows,
    );
  }

  async updateVerificationGroup(
    propertyId: string,
    group: VerificationGroup,
    input: UpdateVerificationGroupInput,
  ): Promise<PropertyVerificationDetailDto> {
    return withDbTransaction(this.db, async () => {
      const prop = await this.getActiveProperty(propertyId);
      const allRows = await this.ensureAllGroupsExistInTx(propertyId);
      const targetRow = allRows.find((r) => r.verificationGroup === group);

      if (!targetRow) {
        throw new VerificationError(
          "INVALID_VERIFICATION_GROUP",
          400,
          `Nhóm xác minh "${group}" không hợp lệ.`,
        );
      }

      const prevStatus = targetRow.status as VerificationStatus;
      const nextStatus = input.status ?? prevStatus;
      const prevNote = targetRow.note;
      const nextNote = input.note !== undefined ? input.note : prevNote;
      const nowIso = this.clock().toISOString();

      if (input.reverify === true) {
        if (
          prevStatus !== "VERIFIED" ||
          (input.status !== undefined && input.status !== "VERIFIED")
        ) {
          throw new VerificationError(
            "INVALID_REVERIFY_STATE",
            400,
            "Chỉ có thể xác minh lại khi nhóm đang ở trạng thái Đã xác minh.",
          );
        }
      }

      // Only update VerifiedAt on:
      // 1. Transitioning into VERIFIED from a non-VERIFIED status, OR
      // 2. Explicit re-verification (`reverify: true`) on an already VERIFIED group.
      // Note-only edits on a VERIFIED group preserve existing VerifiedAt.
      const isTransitionToVerified =
        prevStatus !== "VERIFIED" && nextStatus === "VERIFIED";
      const isExplicitReverify = input.reverify === true;
      const nextVerifiedAt =
        isTransitionToVerified || isExplicitReverify
          ? nowIso
          : targetRow.verifiedAt;

      if (
        nextStatus !== prevStatus ||
        nextNote !== prevNote ||
        isExplicitReverify
      ) {
        await this.db
          .update(propertyVerifications)
          .set({
            status: nextStatus,
            note: nextNote,
            verifiedAt: nextVerifiedAt,
          })
          .where(eq(propertyVerifications.id, targetRow.id));

        await this.historyWriter(this.db, {
          id: crypto.randomUUID(),
          propertyId,
          fieldName: `VerificationGroup:${group}`,
          oldValue: JSON.stringify({
            status: prevStatus,
            note: prevNote,
            ...(isExplicitReverify ? { verifiedAt: targetRow.verifiedAt } : {}),
          }),
          newValue: JSON.stringify({
            status: nextStatus,
            note: nextNote,
            ...(isExplicitReverify
              ? { verifiedAt: nextVerifiedAt, reverify: true }
              : {}),
          }),
          changeReason:
            input.changeReason ?? (isExplicitReverify ? "Xác minh lại" : null),
          changedAt: nowIso,
        });
      }

      const updatedRows = allRows.map((r) =>
        r.id === targetRow.id
          ? {
              ...r,
              status: nextStatus,
              note: nextNote,
              verifiedAt: nextVerifiedAt,
            }
          : r,
      );

      return buildVerificationDetail(
        propertyId,
        prop.verificationStatus as VerificationStatus,
        updatedRows,
      );
    });
  }

  async updateOverallVerificationStatus(
    propertyId: string,
    input: UpdateOverallVerificationInput,
  ): Promise<PropertyVerificationDetailDto> {
    return withDbTransaction(this.db, async () => {
      const prop = await this.getActiveProperty(propertyId);
      const prevStatus = prop.verificationStatus as VerificationStatus;
      const nextStatus = input.verificationStatus;
      const nowIso = this.clock().toISOString();

      if (nextStatus !== prevStatus) {
        await this.db
          .update(properties)
          .set({
            verificationStatus: nextStatus,
            updatedAt: nowIso,
          })
          .where(
            and(eq(properties.id, propertyId), isNull(properties.deletedAt)),
          );

        await this.historyWriter(this.db, {
          id: crypto.randomUUID(),
          propertyId,
          fieldName: "VerificationStatus",
          oldValue: prevStatus,
          newValue: nextStatus,
          changeReason: input.changeReason ?? null,
          changedAt: nowIso,
        });
      }

      const allRows = await this.ensureAllGroupsExistInTx(propertyId);
      return buildVerificationDetail(propertyId, nextStatus, allRows);
    });
  }
}

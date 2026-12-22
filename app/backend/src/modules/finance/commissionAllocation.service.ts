import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import type { SqliteConnection } from "../../core/db/sqlite.js";
import {
  commissionAllocations,
  dealCommissions,
} from "../../core/db/schema.js";
import { AppError } from "../../core/errors/errorHandler.js";

export const PARTICIPANT_ROLES = [
  "BROKER",
  "CO_BROKER",
  "REFERRAL",
  "OTHER",
] as const;

export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export interface AllocationParticipantInput {
  participantName: string;
  participantRole: ParticipantRole;
  shareBps?: number | null;
  allocatedVnd: number;
  notes?: string | null;
}

export interface AllocationItemSummary {
  id: string;
  dealId: string;
  dealCommissionId: string;
  participantName: string;
  participantRole: string;
  shareBps: number | null;
  allocatedVnd: number;
  settledVnd: number;
  outstandingVnd: number;
  settlementStatus: string;
  notes: string | null;
}

export class CommissionAllocationService {
  constructor(private readonly dbConn: SqliteConnection) {}

  async listDealAllocations(dealId: string): Promise<{
    dealId: string;
    expectedGrossVnd: number;
    totalAllocatedVnd: number;
    totalSettledVnd: number;
    totalOutstandingVnd: number;
    reconciled: boolean;
    items: AllocationItemSummary[];
  }> {
    const [comm] = await this.dbConn.db
      .select()
      .from(dealCommissions)
      .where(eq(dealCommissions.dealId, dealId))
      .limit(1);

    if (!comm) {
      throw new AppError(
        404,
        "COMMISSION_NOT_FOUND",
        "Chưa thiết lập hoa hồng cho giao dịch này.",
      );
    }

    const rows = await this.dbConn.db
      .select()
      .from(commissionAllocations)
      .where(eq(commissionAllocations.dealCommissionId, comm.id));

    const items: AllocationItemSummary[] = rows.map((r) => ({
      id: r.id,
      dealId: r.dealId,
      dealCommissionId: r.dealCommissionId,
      participantName: r.participantName,
      participantRole: r.participantRole,
      shareBps: r.shareBps,
      allocatedVnd: r.allocatedVnd,
      settledVnd: r.settledVnd,
      outstandingVnd: Math.max(0, r.allocatedVnd - r.settledVnd),
      settlementStatus: r.settlementStatus,
      notes: r.notes,
    }));

    const totalAllocatedVnd = items.reduce((s, i) => s + i.allocatedVnd, 0);
    const totalSettledVnd = items.reduce((s, i) => s + i.settledVnd, 0);

    return {
      dealId,
      expectedGrossVnd: comm.expectedGrossVnd,
      totalAllocatedVnd,
      totalSettledVnd,
      totalOutstandingVnd: Math.max(0, totalAllocatedVnd - totalSettledVnd),
      reconciled: totalAllocatedVnd === comm.expectedGrossVnd,
      items,
    };
  }

  async setDealAllocations(
    dealId: string,
    participants: AllocationParticipantInput[],
  ) {
    if (participants.length === 0) {
      throw new AppError(
        400,
        "EMPTY_ALLOCATIONS",
        "Cần ít nhất một người tham gia chia hoa hồng.",
      );
    }

    const [comm] = await this.dbConn.db
      .select()
      .from(dealCommissions)
      .where(eq(dealCommissions.dealId, dealId))
      .limit(1);

    if (!comm) {
      throw new AppError(
        404,
        "COMMISSION_NOT_FOUND",
        "Chưa thiết lập hoa hồng cho giao dịch này.",
      );
    }

    let sumAllocated = 0;
    for (const p of participants) {
      if (!Number.isSafeInteger(p.allocatedVnd) || p.allocatedVnd < 0) {
        throw new AppError(
          400,
          "INVALID_ALLOCATION_AMOUNT",
          "Số tiền phân bổ phải là số nguyên VND không âm.",
        );
      }
      if (
        p.shareBps !== undefined &&
        p.shareBps !== null &&
        (!Number.isSafeInteger(p.shareBps) || p.shareBps < 0 || p.shareBps > 10000)
      ) {
        throw new AppError(
          400,
          "INVALID_SHARE_BPS",
          "Tỷ lệ phân bổ (bps) phải nằm trong khoảng 0 đến 10000.",
        );
      }
      sumAllocated += p.allocatedVnd;
    }

    if (sumAllocated !== comm.expectedGrossVnd) {
      throw new AppError(
        400,
        "ALLOCATION_RECONCILIATION_MISMATCH",
        `Tổng phân bổ (${sumAllocated.toLocaleString("vi-VN")} VND) phải khớp chính xác tổng hoa hồng gộp (${comm.expectedGrossVnd.toLocaleString("vi-VN")} VND).`,
      );
    }

    const now = new Date().toISOString();
    await this.dbConn.db
      .delete(commissionAllocations)
      .where(eq(commissionAllocations.dealCommissionId, comm.id));

    for (const p of participants) {
      await this.dbConn.db.insert(commissionAllocations).values({
        id: crypto.randomUUID(),
        dealCommissionId: comm.id,
        dealId,
        participantName: p.participantName.trim(),
        participantRole: p.participantRole,
        shareBps: p.shareBps ?? null,
        allocatedVnd: p.allocatedVnd,
        settledVnd: 0,
        settlementStatus: p.allocatedVnd === 0 ? "SETTLED" : "PENDING",
        notes: p.notes ?? null,
        createdAt: now,
        updatedAt: now,
      });
    }

    return this.listDealAllocations(dealId);
  }

  async recordParticipantSettlement(
    allocationId: string,
    amountVnd: number,
  ): Promise<AllocationItemSummary> {
    if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0) {
      throw new AppError(
        400,
        "INVALID_SETTLEMENT_AMOUNT",
        "Số tiền thanh toán phải là số nguyên dương (VND).",
      );
    }

    const [row] = await this.dbConn.db
      .select()
      .from(commissionAllocations)
      .where(eq(commissionAllocations.id, allocationId))
      .limit(1);

    if (!row) {
      throw new AppError(
        404,
        "ALLOCATION_NOT_FOUND",
        "Không tìm thấy khoản phân bổ hoa hồng.",
      );
    }

    const nextSettled = row.settledVnd + amountVnd;
    if (nextSettled > row.allocatedVnd) {
      throw new AppError(
        400,
        "OVER_SETTLEMENT_REJECTED",
        "Số tiền thanh toán vượt quá phần hoa hồng được phân bổ cho người này.",
      );
    }

    const nextStatus =
      nextSettled === row.allocatedVnd ? "SETTLED" : "PARTIAL";
    const now = new Date().toISOString();

    await this.dbConn.db
      .update(commissionAllocations)
      .set({
        settledVnd: nextSettled,
        settlementStatus: nextStatus,
        updatedAt: now,
      })
      .where(eq(commissionAllocations.id, allocationId));

    return {
      id: row.id,
      dealId: row.dealId,
      dealCommissionId: row.dealCommissionId,
      participantName: row.participantName,
      participantRole: row.participantRole,
      shareBps: row.shareBps,
      allocatedVnd: row.allocatedVnd,
      settledVnd: nextSettled,
      outstandingVnd: row.allocatedVnd - nextSettled,
      settlementStatus: nextStatus,
      notes: row.notes,
    };
  }
}

import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  customers,
  dealHistory,
  deals,
  properties,
  propertySequences,
  propertyViewings,
  type DealHistoryRow,
  type DealRow,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import {
  ACTIVE_DEAL_STATUSES,
  type CreateDealInput,
  type DealStatus,
  type ListDealsQuery,
  type TransitionDealStatusInput,
  type UpdateDealInput,
} from "./deal.schemas.js";

export class DealError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "DealError";
  }
}

export interface DealWarning {
  code:
    | "PROPERTY_HAS_ACTIVE_DEALS"
    | "CUSTOMER_HAS_ACTIVE_DEALS"
    | "PAIR_HAS_ACTIVE_DEALS";
  message: string;
  count: number;
}

export interface DealHistoryInsert {
  id: string;
  dealId: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  changeReason: string | null;
  changedAt: string;
}

export type DealHistoryWriter = (
  db: LibSQLDatabase<typeof schema>,
  entry: DealHistoryInsert,
) => Promise<void>;

const defaultDealHistoryWriter: DealHistoryWriter = async (db, entry) => {
  await db.insert(dealHistory).values(entry);
};

/**
 * Authoritative WP-11B Deal Transition Matrix (OD-11A-01, SD-11A-02, OD-11B-03, OD-11B-04).
 */
export const ALLOWED_DEAL_TRANSITIONS: Record<
  DealStatus,
  readonly DealStatus[]
> = {
  NEGOTIATING: ["DEPOSIT", "CONTRACTED", "LOST", "CANCELLED"],
  DEPOSIT: ["CONTRACTED", "COMPLETED", "CANCELLED", "NEGOTIATING"],
  CONTRACTED: ["COMPLETED", "CANCELLED"],
  LOST: ["NEGOTIATING"],
  CANCELLED: ["NEGOTIATING"],
  COMPLETED: [],
};

export class DealService {
  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly historyWriter: DealHistoryWriter = defaultDealHistoryWriter,
  ) {}

  private async allocateDealCodeInTx(): Promise<string> {
    const updated = await this.db
      .update(propertySequences)
      .set({ nextVal: sql`${propertySequences.nextVal} + 1` })
      .where(eq(propertySequences.name, "DEAL"))
      .returning({ allocated: sql<number>`${propertySequences.nextVal} - 1` });

    const allocated = Number(updated[0]?.allocated ?? 0);
    if (allocated > 0) {
      return `DEAL-${String(allocated).padStart(4, "0")}`;
    }

    await this.db
      .insert(propertySequences)
      .values({ name: "DEAL", nextVal: 2 })
      .onConflictDoUpdate({
        target: propertySequences.name,
        set: { nextVal: sql`${propertySequences.nextVal} + 1` },
      });
    return "DEAL-0001";
  }

  private async computeActiveDealWarnings(
    propertyId: string,
    primaryCustomerId: string,
    excludeDealId?: string,
  ): Promise<DealWarning[]> {
    const activeStatuses = [...ACTIVE_DEAL_STATUSES];
    const activeRows = await this.db
      .select({
        id: deals.id,
        propertyId: deals.propertyId,
        primaryCustomerId: deals.primaryCustomerId,
      })
      .from(deals)
      .where(
        and(isNull(deals.deletedAt), inArray(deals.status, activeStatuses)),
      );

    const others = excludeDealId
      ? activeRows.filter((r) => r.id !== excludeDealId)
      : activeRows;

    const warnings: DealWarning[] = [];
    const sameProp = others.filter((r) => r.propertyId === propertyId).length;
    const sameCust = others.filter(
      (r) => r.primaryCustomerId === primaryCustomerId,
    ).length;
    const samePair = others.filter(
      (r) =>
        r.propertyId === propertyId &&
        r.primaryCustomerId === primaryCustomerId,
    ).length;

    if (samePair > 0) {
      warnings.push({
        code: "PAIR_HAS_ACTIVE_DEALS",
        message: `Đã có ${samePair} giao dịch đang hoạt động giữa khách hàng và bất động sản này.`,
        count: samePair,
      });
    }
    if (sameProp > 0) {
      warnings.push({
        code: "PROPERTY_HAS_ACTIVE_DEALS",
        message: `Bất động sản này hiện có ${sameProp} giao dịch đang hoạt động khác.`,
        count: sameProp,
      });
    }
    if (sameCust > 0) {
      warnings.push({
        code: "CUSTOMER_HAS_ACTIVE_DEALS",
        message: `Khách hàng này hiện có ${sameCust} giao dịch đang hoạt động khác.`,
        count: sameCust,
      });
    }
    return warnings;
  }

  async createDeal(
    input: CreateDealInput,
  ): Promise<{ deal: DealRow; warnings: DealWarning[] }> {
    const [prop] = await this.db
      .select({ id: properties.id, priceVnd: properties.priceVnd })
      .from(properties)
      .where(
        and(eq(properties.id, input.propertyId), isNull(properties.deletedAt)),
      )
      .limit(1);

    if (!prop) {
      throw new DealError(
        "PROPERTY_NOT_FOUND",
        404,
        "Bất động sản không tồn tại hoặc đã bị xóa.",
      );
    }

    const [cust] = await this.db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.id, input.primaryCustomerId),
          isNull(customers.deletedAt),
        ),
      )
      .limit(1);

    if (!cust) {
      throw new DealError(
        "CUSTOMER_NOT_FOUND",
        404,
        "Khách hàng không tồn tại hoặc đã bị xóa.",
      );
    }

    const warnings = await this.computeActiveDealWarnings(
      input.propertyId,
      input.primaryCustomerId,
    );

    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    const created = await withDbTransaction(this.db, async () => {
      const code = await this.allocateDealCodeInTx();
      const row: typeof deals.$inferInsert = {
        id,
        code,
        propertyId: input.propertyId,
        primaryCustomerId: input.primaryCustomerId,
        coBuyerNotes: input.coBuyerNotes ?? null,
        transactionType: input.transactionType,
        status: "NEGOTIATING",
        askingPriceVnd:
          input.askingPriceVnd !== undefined
            ? input.askingPriceVnd
            : (prop.priceVnd ?? null),
        agreedPriceVnd: input.agreedPriceVnd ?? null,
        depositAmountVnd: input.depositAmountVnd ?? null,
        depositDate: input.depositDate ?? null,
        contractDate: input.contractDate ?? null,
        openedAt: now,
        completedAt: null,
        closedAt: null,
        failureReason: null,
        failureNote: null,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      await this.db.insert(deals).values(row);

      await this.historyWriter(this.db, {
        id: crypto.randomUUID(),
        dealId: id,
        fieldName: "status",
        oldValue: null,
        newValue: "NEGOTIATING",
        changeReason: "DealCreated",
        changedAt: now,
      });

      const [saved] = await this.db
        .select()
        .from(deals)
        .where(eq(deals.id, id))
        .limit(1);
      return saved!;
    });

    return { deal: created, warnings };
  }

  async listDeals(query: ListDealsQuery) {
    const conditions: SQL[] = [isNull(deals.deletedAt)];
    if (query.status) conditions.push(eq(deals.status, query.status));
    if (query.propertyId)
      conditions.push(eq(deals.propertyId, query.propertyId));
    if (query.customerId)
      conditions.push(eq(deals.primaryCustomerId, query.customerId));
    if (query.transactionType)
      conditions.push(eq(deals.transactionType, query.transactionType));

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.pageSize;

    const [items, countRows] = await Promise.all([
      this.db
        .select()
        .from(deals)
        .where(whereClause)
        .orderBy(desc(deals.updatedAt), desc(deals.id))
        .limit(query.pageSize)
        .offset(offset),
      this.db
        .select({ total: sql<number>`COUNT(*)` })
        .from(deals)
        .where(whereClause),
    ]);

    return {
      items,
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getDealById(id: string) {
    const [deal] = await this.db
      .select()
      .from(deals)
      .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
      .limit(1);

    if (!deal) {
      throw new DealError("DEAL_NOT_FOUND", 404, "Giao dịch không tồn tại.");
    }

    const [history, viewings] = await Promise.all([
      this.db
        .select()
        .from(dealHistory)
        .where(eq(dealHistory.dealId, id))
        .orderBy(desc(dealHistory.changedAt), desc(dealHistory.id)),
      this.db
        .select()
        .from(propertyViewings)
        .where(
          and(
            eq(propertyViewings.dealId, id),
            isNull(propertyViewings.deletedAt),
          ),
        )
        .orderBy(desc(propertyViewings.viewedAt), desc(propertyViewings.id)),
    ]);

    return { deal, history, viewings };
  }

  async getDealHistory(id: string): Promise<DealHistoryRow[]> {
    const [deal] = await this.db
      .select({ id: deals.id })
      .from(deals)
      .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
      .limit(1);

    if (!deal) {
      throw new DealError("DEAL_NOT_FOUND", 404, "Giao dịch không tồn tại.");
    }

    return this.db
      .select()
      .from(dealHistory)
      .where(eq(dealHistory.dealId, id))
      .orderBy(desc(dealHistory.changedAt), desc(dealHistory.id));
  }

  async updateDeal(id: string, input: UpdateDealInput): Promise<DealRow> {
    if (input.propertyId !== undefined) {
      throw new DealError(
        "IMMUTABLE_FIELD",
        400,
        "Không được phép thay đổi bất động sản (propertyId) sau khi tạo giao dịch.",
      );
    }
    if (input.primaryCustomerId !== undefined) {
      throw new DealError(
        "IMMUTABLE_FIELD",
        400,
        "Không được phép thay đổi khách hàng chính (primaryCustomerId) sau khi tạo giao dịch.",
      );
    }
    if (input.status !== undefined) {
      throw new DealError(
        "STATUS_TRANSITION_REQUIRED",
        400,
        "Vui lòng sử dụng API chuyển trạng thái chuyên biệt (/status) để đổi trạng thái giao dịch.",
      );
    }

    return withDbTransaction(this.db, async () => {
      const [existing] = await this.db
        .select()
        .from(deals)
        .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new DealError("DEAL_NOT_FOUND", 404, "Giao dịch không tồn tại.");
      }

      const now = new Date().toISOString();
      const patch: Partial<typeof deals.$inferInsert> = { updatedAt: now };
      const trackedChanges: Array<{
        fieldName: string;
        oldValue: string | null;
        newValue: string | null;
      }> = [];

      const applyField = <K extends keyof DealRow>(
        key: K,
        val: DealRow[K] | undefined,
        trackHistory = false,
      ) => {
        if (val === undefined) return;
        if (existing[key] === val) return;
        (patch as Record<string, unknown>)[key as string] = val;
        if (trackHistory) {
          trackedChanges.push({
            fieldName: String(key),
            oldValue: existing[key] === null ? null : String(existing[key]),
            newValue: val === null ? null : String(val),
          });
        }
      };

      applyField("coBuyerNotes", input.coBuyerNotes);
      applyField("transactionType", input.transactionType);
      applyField("askingPriceVnd", input.askingPriceVnd, true);
      applyField("agreedPriceVnd", input.agreedPriceVnd, true);
      applyField("depositAmountVnd", input.depositAmountVnd, true);
      applyField("depositDate", input.depositDate, true);
      applyField("contractDate", input.contractDate, true);
      applyField("failureReason", input.failureReason, true);
      applyField("failureNote", input.failureNote, true);
      applyField("notes", input.notes);

      await this.db.update(deals).set(patch).where(eq(deals.id, id));

      for (const ch of trackedChanges) {
        await this.historyWriter(this.db, {
          id: crypto.randomUUID(),
          dealId: id,
          fieldName: ch.fieldName,
          oldValue: ch.oldValue,
          newValue: ch.newValue,
          changeReason: "DealUpdated",
          changedAt: now,
        });
      }

      const [updated] = await this.db
        .select()
        .from(deals)
        .where(eq(deals.id, id))
        .limit(1);
      return updated!;
    });
  }

  async transitionDealStatus(
    id: string,
    input: TransitionDealStatusInput,
  ): Promise<DealRow> {
    return withDbTransaction(this.db, async () => {
      // 1. Re-read current status inside transaction (OD-11B-08)
      const [existing] = await this.db
        .select()
        .from(deals)
        .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new DealError("DEAL_NOT_FOUND", 404, "Giao dịch không tồn tại.");
      }

      const currentStatus = existing.status as DealStatus;
      const nextStatus = input.status;

      if (currentStatus === "COMPLETED") {
        throw new DealError(
          "DEAL_COMPLETED_TERMINAL",
          409,
          "Giao dịch đã hoàn tất (COMPLETED) là trạng thái kết thúc và không thể chuyển đổi hoặc mở lại.",
        );
      }

      const allowed = ALLOWED_DEAL_TRANSITIONS[currentStatus] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new DealError(
          "INVALID_DEAL_TRANSITION",
          409,
          `Không thể chuyển trạng thái giao dịch từ ${currentStatus} sang ${nextStatus}.`,
        );
      }

      const isClosingFailure =
        nextStatus === "LOST" || nextStatus === "CANCELLED";
      const isReopen =
        (currentStatus === "LOST" || currentStatus === "CANCELLED") &&
        nextStatus === "NEGOTIATING";

      if (isClosingFailure && !input.failureReason) {
        throw new DealError(
          "FAILURE_REASON_REQUIRED",
          400,
          "Bắt buộc chọn lý do thất bại/hủy (failureReason) khi đóng giao dịch.",
        );
      }

      if (isReopen && (!input.changeReason || input.changeReason === "")) {
        throw new DealError(
          "REOPEN_REASON_REQUIRED",
          400,
          "Bắt buộc nhập lý do mở lại (changeReason) khi mở lại giao dịch.",
        );
      }

      const now = new Date().toISOString();
      const patch: Partial<typeof deals.$inferInsert> = {
        status: nextStatus,
        updatedAt: now,
      };

      if (nextStatus === "COMPLETED") {
        patch.completedAt = now;
        patch.closedAt = now;
      } else if (isClosingFailure) {
        patch.closedAt = now;
        patch.failureReason = input.failureReason ?? null;
        if (input.failureNote !== undefined) {
          patch.failureNote = input.failureNote;
        }
      } else if (isReopen) {
        patch.closedAt = null;
      }

      if (input.depositAmountVnd !== undefined)
        patch.depositAmountVnd = input.depositAmountVnd;
      if (input.depositDate !== undefined)
        patch.depositDate = input.depositDate;
      if (input.contractDate !== undefined)
        patch.contractDate = input.contractDate;
      if (input.agreedPriceVnd !== undefined)
        patch.agreedPriceVnd = input.agreedPriceVnd;

      await this.db.update(deals).set(patch).where(eq(deals.id, id));

      const reasonSummary = isClosingFailure
        ? [input.failureReason, input.failureNote].filter(Boolean).join(": ")
        : (input.changeReason ?? null);

      await this.historyWriter(this.db, {
        id: crypto.randomUUID(),
        dealId: id,
        fieldName: "status",
        oldValue: currentStatus,
        newValue: nextStatus,
        changeReason: reasonSummary,
        changedAt: now,
      });

      const [updated] = await this.db
        .select()
        .from(deals)
        .where(eq(deals.id, id))
        .limit(1);
      return updated!;
    });
  }

  async softDeleteDeal(id: string): Promise<void> {
    const [existing] = await this.db
      .select({ id: deals.id })
      .from(deals)
      .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new DealError("DEAL_NOT_FOUND", 404, "Giao dịch không tồn tại.");
    }

    const now = new Date().toISOString();
    await this.db
      .update(deals)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(deals.id, id));
  }
}

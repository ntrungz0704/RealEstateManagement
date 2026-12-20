import crypto from "node:crypto";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { SqliteConnection } from "../../core/db/sqlite.js";
import {
  commissionReceipts,
  dealCommissions,
  deals,
  financialTransactions,
  properties,
  customers,
} from "../../core/db/schema.js";
export class FinanceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "FinanceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const COMMISSION_CALC_MODES = ["PERCENT", "FIXED"] as const;
export type CommissionCalcMode = (typeof COMMISSION_CALC_MODES)[number];

export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const FINANCIAL_TX_TYPES = ["INCOME", "EXPENSE"] as const;
export type FinancialTxType = (typeof FINANCIAL_TX_TYPES)[number];

export const FINANCIAL_TX_CATEGORIES = [
  "COMMISSION",
  "MARKETING",
  "VIEWING_COST",
  "REFERRAL_SPLIT",
  "OFFICE",
  "OTHER_INCOME",
  "OTHER_EXPENSE",
] as const;
export type FinancialTxCategory = (typeof FINANCIAL_TX_CATEGORIES)[number];

export interface UpsertDealCommissionInput {
  dealId: string;
  calcMode: CommissionCalcMode;
  ratePercent?: number | null;
  fixedAmountVnd?: number | null;
  splitOutVnd?: number;
  notes?: string | null;
}

export interface CreateCommissionReceiptInput {
  dealId: string;
  amountVnd: number;
  receivedAt: string;
  paymentMethod?: PaymentMethod;
  payerName?: string | null;
  referenceCode?: string | null;
  notes?: string | null;
}

export interface CreateFinancialTxInput {
  type: FinancialTxType;
  category: FinancialTxCategory;
  amountVnd: number;
  occurredAt: string;
  dealId?: string | null;
  propertyId?: string | null;
  paymentMethod?: PaymentMethod;
  description: string;
  notes?: string | null;
}

export class FinanceService {
  private readonly dbConn: SqliteConnection;
  private readonly clock: () => Date;

  constructor(dbConn: SqliteConnection, clock: () => Date = () => new Date()) {
    this.dbConn = dbConn;
    this.clock = clock;
  }

  /**
   * Computes gross and net expected commission with deterministic integer rounding.
   */
  private computeCommissionAmounts(
    calcMode: CommissionCalcMode,
    basePriceVnd: number,
    ratePercent: number | null | undefined,
    fixedAmountVnd: number | null | undefined,
    splitOutVnd: number,
  ): { expectedGrossVnd: number; expectedNetVnd: number } {
    let expectedGrossVnd = 0;
    if (calcMode === "PERCENT") {
      if (ratePercent === null || ratePercent === undefined) {
        throw new FinanceError(
          "COMMISSION_RATE_REQUIRED",
          "Vui lòng nhập tỷ lệ phần trăm hoa hồng (%).",
          400,
        );
      }
      expectedGrossVnd = Math.round((basePriceVnd * ratePercent) / 100);
    } else {
      if (fixedAmountVnd === null || fixedAmountVnd === undefined) {
        throw new FinanceError(
          "COMMISSION_FIXED_REQUIRED",
          "Vui lòng nhập số tiền hoa hồng cố định (VND).",
          400,
        );
      }
      expectedGrossVnd = Math.round(fixedAmountVnd);
    }

    if (splitOutVnd > expectedGrossVnd) {
      throw new FinanceError(
        "SPLIT_EXCEEDS_GROSS",
        "Số tiền chia hoa hồng ngoài không được vượt quá tổng hoa hồng dự kiến.",
        400,
      );
    }

    return {
      expectedGrossVnd,
      expectedNetVnd: Math.max(0, expectedGrossVnd - splitOutVnd),
    };
  }

  async upsertDealCommission(input: UpsertDealCommissionInput) {
    const db = this.dbConn.db;
    const dealRows = await db
      .select()
      .from(deals)
      .where(and(eq(deals.id, input.dealId), sql`${deals.deletedAt} IS NULL`))
      .limit(1);
    const deal = dealRows[0];
    if (!deal) {
      throw new FinanceError("DEAL_NOT_FOUND", "Không tìm thấy giao dịch.", 404);
    }

    const basePrice = deal.agreedPriceVnd ?? deal.askingPriceVnd ?? 0;
    const splitOutVnd = Math.max(0, Math.round(input.splitOutVnd ?? 0));
    const { expectedGrossVnd, expectedNetVnd } = this.computeCommissionAmounts(
      input.calcMode,
      basePrice,
      input.ratePercent,
      input.fixedAmountVnd,
      splitOutVnd,
    );

    const now = this.clock().toISOString();
    const existing = await db
      .select()
      .from(dealCommissions)
      .where(eq(dealCommissions.dealId, input.dealId))
      .limit(1);

    if (existing[0]) {
      await db
        .update(dealCommissions)
        .set({
          calcMode: input.calcMode,
          ratePercent: input.calcMode === "PERCENT" ? (input.ratePercent ?? null) : null,
          fixedAmountVnd:
            input.calcMode === "FIXED" ? (input.fixedAmountVnd ?? null) : null,
          expectedGrossVnd,
          splitOutVnd,
          expectedNetVnd,
          notes: input.notes ?? null,
          updatedAt: now,
        })
        .where(eq(dealCommissions.id, existing[0].id));
      return this.getDealCommission(input.dealId);
    }

    const id = crypto.randomUUID();
    await db.insert(dealCommissions).values({
      id,
      dealId: input.dealId,
      calcMode: input.calcMode,
      ratePercent: input.calcMode === "PERCENT" ? (input.ratePercent ?? null) : null,
      fixedAmountVnd:
        input.calcMode === "FIXED" ? (input.fixedAmountVnd ?? null) : null,
      expectedGrossVnd,
      splitOutVnd,
      expectedNetVnd,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    });

    return this.getDealCommission(input.dealId);
  }

  async getDealCommission(dealId: string) {
    const db = this.dbConn.db;
    const rows = await db
      .select()
      .from(dealCommissions)
      .where(eq(dealCommissions.dealId, dealId))
      .limit(1);
    const commission = rows[0];
    if (!commission) return null;

    const receipts = await db
      .select()
      .from(commissionReceipts)
      .where(eq(commissionReceipts.dealCommissionId, commission.id))
      .orderBy(desc(commissionReceipts.receivedAt));

    const receivedVnd = receipts.reduce((sum, r) => sum + r.amountVnd, 0);
    const remainingVnd = Math.max(0, commission.expectedNetVnd - receivedVnd);

    return {
      ...commission,
      receivedVnd,
      remainingVnd,
      receipts,
    };
  }

  async listDealCommissions() {
    const db = this.dbConn.db;
    const rows = await db
      .select({
        commission: dealCommissions,
        dealCode: deals.code,
        dealStatus: deals.status,
        agreedPriceVnd: deals.agreedPriceVnd,
        askingPriceVnd: deals.askingPriceVnd,
        propertyId: deals.propertyId,
        propertyCode: properties.code,
        propertyTitle: properties.title,
        customerName: customers.fullName,
      })
      .from(dealCommissions)
      .innerJoin(deals, eq(dealCommissions.dealId, deals.id))
      .leftJoin(properties, eq(deals.propertyId, properties.id))
      .leftJoin(customers, eq(deals.primaryCustomerId, customers.id))
      .orderBy(desc(dealCommissions.updatedAt));

    const allReceipts = await db
      .select()
      .from(commissionReceipts)
      .orderBy(desc(commissionReceipts.receivedAt));

    const receiptsByCommission = new Map<string, typeof allReceipts>();
    for (const r of allReceipts) {
      const list = receiptsByCommission.get(r.dealCommissionId) ?? [];
      list.push(r);
      receiptsByCommission.set(r.dealCommissionId, list);
    }

    return rows.map((row) => {
      const receipts = receiptsByCommission.get(row.commission.id) ?? [];
      const receivedVnd = receipts.reduce((sum, r) => sum + r.amountVnd, 0);
      const remainingVnd = Math.max(
        0,
        row.commission.expectedNetVnd - receivedVnd,
      );
      return {
        ...row.commission,
        dealCode: row.dealCode,
        dealStatus: row.dealStatus,
        agreedPriceVnd: row.agreedPriceVnd,
        askingPriceVnd: row.askingPriceVnd,
        propertyId: row.propertyId,
        propertyCode: row.propertyCode,
        propertyTitle: row.propertyTitle,
        customerName: row.customerName,
        receivedVnd,
        remainingVnd,
        receipts,
      };
    });
  }

  /**
   * Records a commission receipt and atomically creates a single linked INCOME
   * transaction in financial_transactions (UNIQUE commission_receipt_id prevents double counting).
   */
  async createCommissionReceipt(input: CreateCommissionReceiptInput) {
    const db = this.dbConn.db;
    const dealRows = await db
      .select()
      .from(deals)
      .where(and(eq(deals.id, input.dealId), sql`${deals.deletedAt} IS NULL`))
      .limit(1);
    const deal = dealRows[0];
    if (!deal) {
      throw new FinanceError("DEAL_NOT_FOUND", "Không tìm thấy giao dịch.", 404);
    }

    const commRows = await db
      .select()
      .from(dealCommissions)
      .where(eq(dealCommissions.dealId, input.dealId))
      .limit(1);
    const comm = commRows[0];
    if (!comm) {
      throw new FinanceError(
        "COMMISSION_NOT_CONFIGURED",
        "Vui lòng thiết lập hoa hồng dự kiến cho giao dịch trước khi ghi nhận đợt thu.",
        400,
      );
    }

    const now = this.clock().toISOString();
    const receiptId = crypto.randomUUID();
    const txId = crypto.randomUUID();
    const paymentMethod = input.paymentMethod ?? "BANK_TRANSFER";

    await this.dbConn.client.execute("BEGIN IMMEDIATE");
    try {
      await db.insert(commissionReceipts).values({
        id: receiptId,
        dealCommissionId: comm.id,
        dealId: deal.id,
        amountVnd: Math.round(input.amountVnd),
        receivedAt: input.receivedAt,
        paymentMethod,
        payerName: input.payerName ?? null,
        referenceCode: input.referenceCode ?? null,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
      });

      await db.insert(financialTransactions).values({
        id: txId,
        type: "INCOME",
        category: "COMMISSION",
        amountVnd: Math.round(input.amountVnd),
        occurredAt: input.receivedAt,
        dealId: deal.id,
        propertyId: deal.propertyId,
        commissionReceiptId: receiptId,
        paymentMethod,
        description: `Thu hoa hồng giao dịch ${deal.code}${input.payerName ? ` (${input.payerName})` : ""}`,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
      });

      await this.dbConn.client.execute("COMMIT");
    } catch (err) {
      await this.dbConn.client.execute("ROLLBACK");
      throw err;
    }

    return this.getDealCommission(deal.id);
  }

  async deleteCommissionReceipt(receiptId: string) {
    const db = this.dbConn.db;
    const rows = await db
      .select()
      .from(commissionReceipts)
      .where(eq(commissionReceipts.id, receiptId))
      .limit(1);
    if (!rows[0]) {
      throw new FinanceError(
        "RECEIPT_NOT_FOUND",
        "Không tìm thấy đợt thu hoa hồng.",
        404,
      );
    }
    // ON DELETE CASCADE on financial_transactions.commission_receipt_id cleans up the linked ledger entry
    await db
      .delete(commissionReceipts)
      .where(eq(commissionReceipts.id, receiptId));
    return { deleted: true };
  }

  /**
   * Creates a manual brokerage income or expense transaction.
   * Enforces OD-11A-05: dealId and propertyId are nullable, but if both are provided,
   * deal.propertyId must match propertyId.
   * Prevents manual COMMISSION income entry to guarantee anti double-counting.
   */
  async createFinancialTransaction(input: CreateFinancialTxInput) {
    const db = this.dbConn.db;

    if (input.type === "INCOME" && input.category === "COMMISSION") {
      throw new FinanceError(
        "USE_COMMISSION_RECEIPT",
        "Thu hoa hồng phải được ghi nhận qua Đợt thu hoa hồng của Giao dịch để tránh tính trùng.",
        400,
      );
    }

    let resolvedPropertyId = input.propertyId ?? null;

    if (input.dealId) {
      const dealRows = await db
        .select()
        .from(deals)
        .where(and(eq(deals.id, input.dealId), sql`${deals.deletedAt} IS NULL`))
        .limit(1);
      const deal = dealRows[0];
      if (!deal) {
        throw new FinanceError("DEAL_NOT_FOUND", "Không tìm thấy giao dịch.", 404);
      }
      if (resolvedPropertyId && resolvedPropertyId !== deal.propertyId) {
        throw new FinanceError(
          "DEAL_PROPERTY_MISMATCH",
          "Bất động sản được chọn không khớp với bất động sản của giao dịch.",
          400,
        );
      }
      resolvedPropertyId = resolvedPropertyId ?? deal.propertyId;
    } else if (resolvedPropertyId) {
      const propRows = await db
        .select({ id: properties.id })
        .from(properties)
        .where(eq(properties.id, resolvedPropertyId))
        .limit(1);
      if (!propRows[0]) {
        throw new FinanceError(
          "PROPERTY_NOT_FOUND",
          "Không tìm thấy bất động sản.",
          404,
        );
      }
    }

    const now = this.clock().toISOString();
    const id = crypto.randomUUID();
    await db.insert(financialTransactions).values({
      id,
      type: input.type,
      category: input.category,
      amountVnd: Math.round(input.amountVnd),
      occurredAt: input.occurredAt,
      dealId: input.dealId ?? null,
      propertyId: resolvedPropertyId,
      commissionReceiptId: null,
      paymentMethod: input.paymentMethod ?? "BANK_TRANSFER",
      description: input.description.trim(),
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    });

    const created = await db
      .select()
      .from(financialTransactions)
      .where(eq(financialTransactions.id, id))
      .limit(1);
    return created[0];
  }

  async deleteFinancialTransaction(id: string) {
    const db = this.dbConn.db;
    const rows = await db
      .select()
      .from(financialTransactions)
      .where(eq(financialTransactions.id, id))
      .limit(1);
    const tx = rows[0];
    if (!tx) {
      throw new FinanceError(
        "TRANSACTION_NOT_FOUND",
        "Không tìm thấy giao dịch thu chi.",
        404,
      );
    }
    if (tx.commissionReceiptId) {
      throw new FinanceError(
        "LINKED_COMMISSION_RECEIPT",
        "Khoản thu này gắn với Đợt thu hoa hồng. Vui lòng xóa từ danh sách Đợt thu hoa hồng.",
        400,
      );
    }
    await db
      .delete(financialTransactions)
      .where(eq(financialTransactions.id, id));
    return { deleted: true };
  }

  async listFinancialTransactions(params: {
    type?: FinancialTxType;
    category?: FinancialTxCategory;
    fromDate?: string;
    toDate?: string;
    limit?: number;
  }) {
    const db = this.dbConn.db;
    const conditions = [];
    if (params.type) {
      conditions.push(eq(financialTransactions.type, params.type));
    }
    if (params.category) {
      conditions.push(eq(financialTransactions.category, params.category));
    }
    if (params.fromDate) {
      conditions.push(gte(financialTransactions.occurredAt, params.fromDate));
    }
    if (params.toDate) {
      conditions.push(lte(financialTransactions.occurredAt, params.toDate));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await db
      .select({
        tx: financialTransactions,
        dealCode: deals.code,
        propertyCode: properties.code,
        propertyTitle: properties.title,
      })
      .from(financialTransactions)
      .leftJoin(deals, eq(financialTransactions.dealId, deals.id))
      .leftJoin(properties, eq(financialTransactions.propertyId, properties.id))
      .where(whereClause)
      .orderBy(desc(financialTransactions.occurredAt), desc(financialTransactions.id))
      .limit(params.limit ?? 200);

    return rows.map((r) => ({
      ...r.tx,
      dealCode: r.dealCode,
      propertyCode: r.propertyCode,
      propertyTitle: r.propertyTitle,
    }));
  }

  /**
   * Computes Brokerage Cashflow Summary strictly from financial_transactions
   * (excluding Deal deposits per OD-11A-04, and preventing commission double-counting).
   */
  async getCashflowSummary(params?: { fromDate?: string; toDate?: string }) {
    const db = this.dbConn.db;
    const conditions = [];
    if (params?.fromDate) {
      conditions.push(gte(financialTransactions.occurredAt, params.fromDate));
    }
    if (params?.toDate) {
      conditions.push(lte(financialTransactions.occurredAt, params.toDate));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const txs = await db
      .select()
      .from(financialTransactions)
      .where(whereClause);

    let totalIncomeVnd = 0;
    let commissionIncomeVnd = 0;
    let otherIncomeVnd = 0;
    let totalExpenseVnd = 0;

    for (const tx of txs) {
      if (tx.type === "INCOME") {
        totalIncomeVnd += tx.amountVnd;
        if (tx.category === "COMMISSION") {
          commissionIncomeVnd += tx.amountVnd;
        } else {
          otherIncomeVnd += tx.amountVnd;
        }
      } else {
        totalExpenseVnd += tx.amountVnd;
      }
    }

    const allCommissions = await db.select().from(dealCommissions);
    const totalExpectedNetCommissionVnd = allCommissions.reduce(
      (sum, c) => sum + c.expectedNetVnd,
      0,
    );
    const totalSplitOutVnd = allCommissions.reduce(
      (sum, c) => sum + c.splitOutVnd,
      0,
    );

    const allReceipts = await db.select().from(commissionReceipts);
    const totalReceivedCommissionVnd = allReceipts.reduce(
      (sum, r) => sum + r.amountVnd,
      0,
    );
    const pendingCommissionVnd = Math.max(
      0,
      totalExpectedNetCommissionVnd - totalReceivedCommissionVnd,
    );

    return {
      totalIncomeVnd,
      commissionIncomeVnd,
      otherIncomeVnd,
      totalExpenseVnd,
      netCashflowVnd: totalIncomeVnd - totalExpenseVnd,
      totalExpectedNetCommissionVnd,
      totalSplitOutVnd,
      totalReceivedCommissionVnd,
      pendingCommissionVnd,
      transactionCount: txs.length,
    };
  }
}

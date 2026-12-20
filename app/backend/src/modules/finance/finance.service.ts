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
  rateBps?: number | null;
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
  idempotencyKey?: string | null;
  notes?: string | null;
}

export interface VoidCommissionReceiptInput {
  receiptId: string;
  reason: string;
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

function assertSafeNonNegativeInt(value: number, fieldLabel: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new FinanceError(
      "INVALID_INTEGER_AMOUNT",
      `${fieldLabel} phải là số nguyên không âm hợp lệ.`,
      400,
    );
  }
}

function assertSafePositiveInt(value: number, fieldLabel: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new FinanceError(
      "INVALID_POSITIVE_INTEGER",
      `${fieldLabel} phải là số nguyên dương hợp lệ.`,
      400,
    );
  }
}

export class FinanceService {
  private readonly dbConn: SqliteConnection;
  private readonly clock: () => Date;

  constructor(dbConn: SqliteConnection, clock: () => Date = () => new Date()) {
    this.dbConn = dbConn;
    this.clock = clock;
  }

  /**
   * Canonical commission calculation per OD-REM-02 & OD-REM-04:
   * - rate_bps integer in [0, 10000]
   * - Math.round((agreed_price_vnd * rate_bps) / 10000)
   * - No fallback to asking price when agreed_price_vnd is missing
   * - split_out_vnd >= 0 and <= expected_gross_vnd
   */
  private computeCommissionAmounts(
    calcMode: CommissionCalcMode,
    agreedPriceVnd: number | null,
    rateBps: number | null | undefined,
    fixedAmountVnd: number | null | undefined,
    splitOutVnd: number,
  ): { expectedGrossVnd: number; expectedNetVnd: number } {
    assertSafeNonNegativeInt(splitOutVnd, "Số tiền chia hoa hồng ngoài");

    let expectedGrossVnd = 0;
    if (calcMode === "PERCENT") {
      if (agreedPriceVnd === null || agreedPriceVnd === undefined) {
        throw new FinanceError(
          "AGREED_PRICE_REQUIRED",
          "Giao dịch chưa có giá chốt (agreed_price_vnd). Không thể tính hoa hồng theo tỷ lệ phần trăm.",
          400,
        );
      }
      assertSafeNonNegativeInt(agreedPriceVnd, "Giá chốt giao dịch");

      if (
        rateBps === null ||
        rateBps === undefined ||
        !Number.isSafeInteger(rateBps) ||
        rateBps < 0 ||
        rateBps > 10000
      ) {
        throw new FinanceError(
          "INVALID_RATE_BPS",
          "Tỷ lệ hoa hồng (rate_bps) phải là số nguyên từ 0 đến 10000 (tương ứng 0% – 100%).",
          400,
        );
      }

      // Check multiplication overflow safety before computing
      if (
        rateBps > 0 &&
        agreedPriceVnd > Math.floor(Number.MAX_SAFE_INTEGER / rateBps)
      ) {
        throw new FinanceError(
          "AMOUNT_OVERFLOW",
          "Giá trị tính toán vượt quá giới hạn số nguyên an toàn.",
          400,
        );
      }

      expectedGrossVnd = Math.round((agreedPriceVnd * rateBps) / 10000);
    } else {
      if (fixedAmountVnd === null || fixedAmountVnd === undefined) {
        throw new FinanceError(
          "COMMISSION_FIXED_REQUIRED",
          "Vui lòng nhập số tiền hoa hồng cố định (VND).",
          400,
        );
      }
      assertSafeNonNegativeInt(fixedAmountVnd, "Hoa hồng cố định");
      expectedGrossVnd = fixedAmountVnd;
    }

    if (splitOutVnd > expectedGrossVnd) {
      throw new FinanceError(
        "SPLIT_EXCEEDS_GROSS",
        "Số tiền chia hoa hồng ngoài không được vượt quá tổng hoa hồng dự kiến.",
        400,
      );
    }

    const expectedNetVnd = expectedGrossVnd - splitOutVnd;
    assertSafeNonNegativeInt(expectedNetVnd, "Hoa hồng ròng dự kiến");

    return { expectedGrossVnd, expectedNetVnd };
  }

  /**
   * Single consistent domain helper for active received & remaining balance (OD-REM-04).
   */
  private calculateBalance(
    expectedNetVnd: number,
    receipts: Array<{ amountVnd: number; status: string }>,
  ): { receivedVnd: number; remainingVnd: number } {
    const receivedVnd = receipts
      .filter((r) => r.status === "ACTIVE")
      .reduce((sum, r) => sum + r.amountVnd, 0);
    const remainingVnd = Math.max(0, expectedNetVnd - receivedVnd);
    return { receivedVnd, remainingVnd };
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

    const splitOutVnd = input.splitOutVnd ?? 0;
    const { expectedGrossVnd, expectedNetVnd } = this.computeCommissionAmounts(
      input.calcMode,
      deal.agreedPriceVnd,
      input.rateBps,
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
      // Ensure updated expectedNetVnd does not drop below already-active received cash
      const existingReceipts = await db
        .select()
        .from(commissionReceipts)
        .where(eq(commissionReceipts.dealCommissionId, existing[0].id));
      const { receivedVnd } = this.calculateBalance(
        expectedNetVnd,
        existingReceipts,
      );
      if (expectedNetVnd < receivedVnd) {
        throw new FinanceError(
          "NET_BELOW_RECEIVED",
          "Hoa hồng ròng dự kiến không được nhỏ hơn số tiền hoa hồng đã thu thực tế.",
          400,
        );
      }

      await db
        .update(dealCommissions)
        .set({
          calcMode: input.calcMode,
          rateBps: input.calcMode === "PERCENT" ? (input.rateBps ?? null) : null,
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
      rateBps: input.calcMode === "PERCENT" ? (input.rateBps ?? null) : null,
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

    const { receivedVnd, remainingVnd } = this.calculateBalance(
      commission.expectedNetVnd,
      receipts,
    );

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
      const { receivedVnd, remainingVnd } = this.calculateBalance(
        row.commission.expectedNetVnd,
        receipts,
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
   * Records a commission receipt inside BEGIN IMMEDIATE transaction:
   * - Idempotent when idempotencyKey matches an existing receipt.
   * - Enforces OD-REM-04: receipt amount <= remaining expected net commission balance.
   * - Atomically inserts 1 linked ACTIVE INCOME transaction (UNIQUE commission_receipt_id).
   */
  async createCommissionReceipt(input: CreateCommissionReceiptInput) {
    assertSafePositiveInt(input.amountVnd, "Số tiền thu hoa hồng");

    const db = this.dbConn.db;
    const now = this.clock().toISOString();
    const paymentMethod = input.paymentMethod ?? "BANK_TRANSFER";
    const idempotencyKey = input.idempotencyKey?.trim() || null;

    await this.dbConn.client.execute("BEGIN IMMEDIATE");
    try {
      if (idempotencyKey) {
        const existingByKey = await db
          .select()
          .from(commissionReceipts)
          .where(eq(commissionReceipts.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existingByKey[0]) {
          await this.dbConn.client.execute("COMMIT");
          return this.getDealCommission(existingByKey[0].dealId);
        }
      }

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

      const existingReceipts = await db
        .select()
        .from(commissionReceipts)
        .where(eq(commissionReceipts.dealCommissionId, comm.id));

      const { remainingVnd } = this.calculateBalance(
        comm.expectedNetVnd,
        existingReceipts,
      );

      if (input.amountVnd > remainingVnd) {
        throw new FinanceError(
          "RECEIPT_EXCEEDS_REMAINING",
          `Số tiền thu (${input.amountVnd.toLocaleString("vi-VN")} ₫) vượt quá số dư hoa hồng còn lại (${remainingVnd.toLocaleString("vi-VN")} ₫).`,
          400,
        );
      }

      const receiptId = crypto.randomUUID();
      const txId = crypto.randomUUID();

      await db.insert(commissionReceipts).values({
        id: receiptId,
        dealCommissionId: comm.id,
        dealId: deal.id,
        amountVnd: input.amountVnd,
        receivedAt: input.receivedAt,
        paymentMethod,
        payerName: input.payerName ?? null,
        referenceCode: input.referenceCode ?? null,
        idempotencyKey,
        status: "ACTIVE",
        voidedAt: null,
        voidReason: null,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
      });

      await db.insert(financialTransactions).values({
        id: txId,
        type: "INCOME",
        category: "COMMISSION",
        amountVnd: input.amountVnd,
        occurredAt: input.receivedAt,
        dealId: deal.id,
        propertyId: deal.propertyId,
        commissionReceiptId: receiptId,
        status: "ACTIVE",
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

    return this.getDealCommission(input.dealId);
  }

  /**
   * Controlled void/reversal per OD-REM-03:
   * - Never hard-deletes the receipt or its linked financial transaction.
   * - Marks receipt VOIDED with voided_at + void_reason, and marks linked tx REVERSED.
   * - Safe & idempotent on repeated calls.
   */
  async voidCommissionReceipt(input: VoidCommissionReceiptInput) {
    const reason = input.reason.trim();
    if (reason.length < 3) {
      throw new FinanceError(
        "VOID_REASON_REQUIRED",
        "Vui lòng nhập lý do hủy/đảo bút toán (tối thiểu 3 ký tự).",
        400,
      );
    }

    const db = this.dbConn.db;
    const now = this.clock().toISOString();

    await this.dbConn.client.execute("BEGIN IMMEDIATE");
    try {
      const rows = await db
        .select()
        .from(commissionReceipts)
        .where(eq(commissionReceipts.id, input.receiptId))
        .limit(1);
      const receipt = rows[0];
      if (!receipt) {
        throw new FinanceError(
          "RECEIPT_NOT_FOUND",
          "Không tìm thấy đợt thu hoa hồng.",
          404,
        );
      }

      if (receipt.status === "VOIDED") {
        await this.dbConn.client.execute("COMMIT");
        return { voided: true, alreadyVoided: true, receiptId: receipt.id };
      }

      await db
        .update(commissionReceipts)
        .set({
          status: "VOIDED",
          voidedAt: now,
          voidReason: reason,
          updatedAt: now,
        })
        .where(eq(commissionReceipts.id, receipt.id));

      await db
        .update(financialTransactions)
        .set({
          status: "REVERSED",
          notes: `[ĐÃ HỦY: ${reason}]`,
          updatedAt: now,
        })
        .where(eq(financialTransactions.commissionReceiptId, receipt.id));

      await this.dbConn.client.execute("COMMIT");
      return { voided: true, alreadyVoided: false, receiptId: receipt.id };
    } catch (err) {
      await this.dbConn.client.execute("ROLLBACK");
      throw err;
    }
  }

  /**
   * Creates a manual brokerage income or expense transaction.
   * Enforces OD-11A-05 and prevents manual COMMISSION income entry.
   */
  async createFinancialTransaction(input: CreateFinancialTxInput) {
    assertSafePositiveInt(input.amountVnd, "Số tiền giao dịch");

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
      amountVnd: input.amountVnd,
      occurredAt: input.occurredAt,
      dealId: input.dealId ?? null,
      propertyId: resolvedPropertyId,
      commissionReceiptId: null,
      status: "ACTIVE",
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
        "Khoản thu này gắn với Đợt thu hoa hồng. Vui lòng dùng thao tác Hủy/Đảo bút toán thay vì xóa.",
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
   * Computes Brokerage Cashflow Summary:
   * - Active financial_transactions only (REVERSED excluded, Deal deposits excluded per OD-11A-04)
   * - Active commission_receipts preserved across all deals (even LOST/CANCELLED per OD-REM-05)
   * - Expected & Pending commission exclude LOST / CANCELLED deals per OD-REM-05
   */
  async getCashflowSummary(params?: { fromDate?: string; toDate?: string }) {
    const db = this.dbConn.db;
    const conditions = [eq(financialTransactions.status, "ACTIVE")];
    if (params?.fromDate) {
      conditions.push(gte(financialTransactions.occurredAt, params.fromDate));
    }
    if (params?.toDate) {
      conditions.push(lte(financialTransactions.occurredAt, params.toDate));
    }

    const txs = await db
      .select()
      .from(financialTransactions)
      .where(and(...conditions));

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

    const commissionRows = await db
      .select({
        commission: dealCommissions,
        dealStatus: deals.status,
      })
      .from(dealCommissions)
      .innerJoin(deals, eq(dealCommissions.dealId, deals.id));

    const allActiveReceipts = await db
      .select()
      .from(commissionReceipts)
      .where(eq(commissionReceipts.status, "ACTIVE"));

    const activeReceivedByComm = new Map<string, number>();
    let totalReceivedCommissionVnd = 0;
    for (const r of allActiveReceipts) {
      totalReceivedCommissionVnd += r.amountVnd;
      activeReceivedByComm.set(
        r.dealCommissionId,
        (activeReceivedByComm.get(r.dealCommissionId) ?? 0) + r.amountVnd,
      );
    }

    let totalExpectedNetCommissionVnd = 0;
    let totalSplitOutVnd = 0;
    let pendingCommissionVnd = 0;

    for (const row of commissionRows) {
      if (row.dealStatus === "LOST" || row.dealStatus === "CANCELLED") {
        continue;
      }
      totalExpectedNetCommissionVnd += row.commission.expectedNetVnd;
      totalSplitOutVnd += row.commission.splitOutVnd;
      const receivedForDeal = activeReceivedByComm.get(row.commission.id) ?? 0;
      pendingCommissionVnd += Math.max(
        0,
        row.commission.expectedNetVnd - receivedForDeal,
      );
    }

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

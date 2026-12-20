import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  COMMISSION_CALC_MODES,
  FINANCIAL_TX_CATEGORIES,
  FINANCIAL_TX_TYPES,
  PAYMENT_METHODS,
  type FinanceService,
} from "./finance.service.js";

const dealIdParamSchema = z.object({
  dealId: z.string().uuid("Mã giao dịch không hợp lệ."),
});

const idParamSchema = z.object({
  id: z.string().uuid("Mã bản ghi không hợp lệ."),
});

const upsertCommissionSchema = z.object({
  calcMode: z.enum(COMMISSION_CALC_MODES),
  rateBps: z.number().int().min(0).max(10000).nullable().optional(),
  fixedAmountVnd: z.number().int().min(0).nullable().optional(),
  splitOutVnd: z.number().int().min(0).default(0),
  notes: z.string().max(2000).nullable().optional(),
});

const createReceiptSchema = z.object({
  amountVnd: z.number().int().positive("Số tiền thu phải lớn hơn 0."),
  receivedAt: z.string().min(1, "Vui lòng chọn ngày thu."),
  paymentMethod: z.enum(PAYMENT_METHODS).default("BANK_TRANSFER"),
  payerName: z.string().max(150).nullable().optional(),
  referenceCode: z.string().max(100).nullable().optional(),
  idempotencyKey: z.string().max(128).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

const voidReceiptSchema = z.object({
  reason: z.string().trim().min(3, "Vui lòng nhập lý do hủy (tối thiểu 3 ký tự).").max(500),
});

const createTxSchema = z.object({
  type: z.enum(FINANCIAL_TX_TYPES),
  category: z.enum(FINANCIAL_TX_CATEGORIES),
  amountVnd: z.number().int().positive("Số tiền phải lớn hơn 0."),
  occurredAt: z.string().min(1, "Vui lòng chọn ngày phát sinh."),
  dealId: z.string().uuid().nullable().optional(),
  propertyId: z.string().uuid().nullable().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).default("BANK_TRANSFER"),
  description: z.string().trim().min(2, "Vui lòng nhập mô tả khoản thu/chi.").max(300),
  notes: z.string().max(2000).nullable().optional(),
});

const listTxQuerySchema = z.object({
  type: z.enum(FINANCIAL_TX_TYPES).optional(),
  category: z.enum(FINANCIAL_TX_CATEGORIES).optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

const summaryQuerySchema = z.object({
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
});

export function registerFinanceRoutes(
  app: FastifyInstance,
  authService: AuthService,
  financeService: FinanceService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/finance/summary",
    { preHandler: requireAuth },
    async (request, reply) => {
      const query = summaryQuerySchema.parse(request.query);
      const data = await financeService.getCashflowSummary(query);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.get(
    "/api/v1/finance/commissions",
    { preHandler: requireAuth },
    async (_request, reply) => {
      const data = await financeService.listDealCommissions();
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.put(
    "/api/v1/finance/deals/:dealId/commission",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { dealId } = dealIdParamSchema.parse(request.params);
      const body = upsertCommissionSchema.parse(request.body);
      const data = await financeService.upsertDealCommission({
        dealId,
        ...body,
      });
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.post(
    "/api/v1/finance/deals/:dealId/receipts",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { dealId } = dealIdParamSchema.parse(request.params);
      const body = createReceiptSchema.parse(request.body);
      const data = await financeService.createCommissionReceipt({
        dealId,
        ...body,
      });
      return reply.status(201).send({ ok: true, data });
    },
  );

  // OD-REM-03: Controlled void/reversal with audit trail (no hard delete)
  app.post(
    "/api/v1/finance/receipts/:id/void",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const body = voidReceiptSchema.parse(request.body);
      const data = await financeService.voidCommissionReceipt({
        receiptId: id,
        reason: body.reason,
      });
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.get(
    "/api/v1/finance/transactions",
    { preHandler: requireAuth },
    async (request, reply) => {
      const query = listTxQuerySchema.parse(request.query);
      const data = await financeService.listFinancialTransactions(query);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.post(
    "/api/v1/finance/transactions",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = createTxSchema.parse(request.body);
      const data = await financeService.createFinancialTransaction(body);
      return reply.status(201).send({ ok: true, data });
    },
  );

  app.delete(
    "/api/v1/finance/transactions/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const data = await financeService.deleteFinancialTransaction(id);
      return reply.status(200).send({ ok: true, data });
    },
  );
}

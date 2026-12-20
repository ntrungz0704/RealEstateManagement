import { z } from "zod";

export const DEAL_STATUSES = [
  "NEGOTIATING",
  "DEPOSIT",
  "CONTRACTED",
  "COMPLETED",
  "LOST",
  "CANCELLED",
] as const;

export type DealStatus = (typeof DEAL_STATUSES)[number];

export const ACTIVE_DEAL_STATUSES: readonly DealStatus[] = [
  "NEGOTIATING",
  "DEPOSIT",
  "CONTRACTED",
];

export const DEAL_FAILURE_REASONS = [
  "PRICE_MISMATCH",
  "CUSTOMER_WITHDREW",
  "OWNER_WITHDREW",
  "LEGAL_ISSUE",
  "FINANCING_FAILED",
  "OTHER",
] as const;

export type DealFailureReason = (typeof DEAL_FAILURE_REASONS)[number];

export const DEAL_TRANSACTION_TYPES = ["SALE", "RENT"] as const;

const nonNegIntVnd = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER);

const isoDateOptional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải theo định dạng YYYY-MM-DD.")
  .nullable()
  .optional();

export const createDealSchema = z
  .object({
    propertyId: z.string().min(1),
    primaryCustomerId: z.string().min(1),
    coBuyerNotes: z.string().max(1000).nullable().optional(),
    transactionType: z.enum(DEAL_TRANSACTION_TYPES).default("SALE"),
    askingPriceVnd: nonNegIntVnd.nullable().optional(),
    agreedPriceVnd: nonNegIntVnd.nullable().optional(),
    depositAmountVnd: nonNegIntVnd.nullable().optional(),
    depositDate: isoDateOptional,
    contractDate: isoDateOptional,
    notes: z.string().max(5000).nullable().optional(),
  })
  .strict();

export type CreateDealInput = z.infer<typeof createDealSchema>;

export const updateDealSchema = z.object({
  propertyId: z.unknown().optional(),
  primaryCustomerId: z.unknown().optional(),
  status: z.unknown().optional(),
  coBuyerNotes: z.string().max(1000).nullable().optional(),
  transactionType: z.enum(DEAL_TRANSACTION_TYPES).optional(),
  askingPriceVnd: nonNegIntVnd.nullable().optional(),
  agreedPriceVnd: nonNegIntVnd.nullable().optional(),
  depositAmountVnd: nonNegIntVnd.nullable().optional(),
  depositDate: isoDateOptional,
  contractDate: isoDateOptional,
  failureReason: z.enum(DEAL_FAILURE_REASONS).nullable().optional(),
  failureNote: z.string().max(2000).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
});

export type UpdateDealInput = z.infer<typeof updateDealSchema>;

export const transitionDealStatusSchema = z
  .object({
    status: z.enum(DEAL_STATUSES),
    failureReason: z.enum(DEAL_FAILURE_REASONS).nullable().optional(),
    failureNote: z.string().max(2000).nullable().optional(),
    changeReason: z.string().trim().max(1000).nullable().optional(),
    depositAmountVnd: nonNegIntVnd.nullable().optional(),
    depositDate: isoDateOptional,
    contractDate: isoDateOptional,
    agreedPriceVnd: nonNegIntVnd.nullable().optional(),
  })
  .strict();

export type TransitionDealStatusInput = z.infer<
  typeof transitionDealStatusSchema
>;

export const listDealsQuerySchema = z.object({
  status: z.enum(DEAL_STATUSES).optional(),
  propertyId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  transactionType: z.enum(DEAL_TRANSACTION_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListDealsQuery = z.infer<typeof listDealsQuerySchema>;

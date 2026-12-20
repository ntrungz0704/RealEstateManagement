import { z } from "zod";

/**
 * OD-11B-02: Actual Property Viewing outcomes ONLY (NO_SHOW & CANCELLED belong to viewing_appointments).
 */
export const VIEWING_OUTCOMES = [
  "INTERESTED",
  "CONSIDERING",
  "OFFERED",
  "NOT_SUITABLE",
] as const;

export type ViewingOutcome = (typeof VIEWING_OUTCOMES)[number];

const nonNegIntVnd = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER);

export const createViewingSchema = z
  .object({
    propertyId: z.string().min(1),
    customerId: z.string().min(1),
    appointmentId: z.string().min(1).nullable().optional(),
    dealId: z.string().min(1).nullable().optional(),
    viewedAt: z.string().datetime(),
    guideName: z.string().max(200).nullable().optional(),
    outcome: z.enum(VIEWING_OUTCOMES).default("CONSIDERING"),
    interestLevel: z.number().int().min(1).max(5).nullable().optional(),
    offeredPriceVnd: nonNegIntVnd.nullable().optional(),
    customerFeedback: z.string().max(3000).nullable().optional(),
    rejectionReason: z.string().max(1000).nullable().optional(),
    nextActionNote: z.string().max(1000).nullable().optional(),
    notes: z.string().max(3000).nullable().optional(),
  })
  .strict();

export type CreateViewingInput = z.infer<typeof createViewingSchema>;

export const updateViewingSchema = z
  .object({
    appointmentId: z.string().min(1).nullable().optional(),
    dealId: z.string().min(1).nullable().optional(),
    viewedAt: z.string().datetime().optional(),
    guideName: z.string().max(200).nullable().optional(),
    outcome: z.enum(VIEWING_OUTCOMES).optional(),
    interestLevel: z.number().int().min(1).max(5).nullable().optional(),
    offeredPriceVnd: nonNegIntVnd.nullable().optional(),
    customerFeedback: z.string().max(3000).nullable().optional(),
    rejectionReason: z.string().max(1000).nullable().optional(),
    nextActionNote: z.string().max(1000).nullable().optional(),
    notes: z.string().max(3000).nullable().optional(),
  })
  .strict();

export type UpdateViewingInput = z.infer<typeof updateViewingSchema>;

export const listViewingsQuerySchema = z.object({
  propertyId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  dealId: z.string().min(1).optional(),
  outcome: z.enum(VIEWING_OUTCOMES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListViewingsQuery = z.infer<typeof listViewingsQuerySchema>;

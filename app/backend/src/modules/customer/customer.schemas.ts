import { z } from "zod";
import { DEFAULT_PROPERTY_TYPES } from "../property/propertyTypeConfig.js";

const CANONICAL_PROPERTY_TYPE_CODES = DEFAULT_PROPERTY_TYPES.map(
  (t) => t.code,
) as [string, ...string[]];

export const CUSTOMER_SOURCE_TAGS = [
  "FACEBOOK",
  "ZALO",
  "REFERRAL",
  "WALK_IN",
  "WEBSITE",
  "OTHER",
  "MANUAL",
] as const;

export type CustomerSourceTag = (typeof CUSTOMER_SOURCE_TAGS)[number];

export const CUSTOMER_PIPELINE_STAGES = [
  "NEW_LEAD",
  "CONTACTED",
  "QUALIFIED",
  "VIEWING_SCHEDULED",
  "NEGOTIATING",
  "WON",
  "LOST",
] as const;

export type CustomerPipelineStage = (typeof CUSTOMER_PIPELINE_STAGES)[number];

export const CUSTOMER_PROPERTY_STATUSES = [
  "INTERESTED",
  "VIEWED",
  "REJECTED",
  "OFFERED",
] as const;

export type CustomerPropertyStatus =
  (typeof CUSTOMER_PROPERTY_STATUSES)[number];

const VN_PHONE_REGEX = /^0(3|5|7|8|9)[0-9]{8}$/;

export function normalizeVietnamPhone(
  raw: string | null | undefined,
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  let cleaned = trimmed.replace(/[\s.\-()]/g, "");
  if (cleaned.startsWith("+84")) {
    cleaned = `0${cleaned.slice(3)}`;
  } else if (cleaned.startsWith("84") && cleaned.length >= 10) {
    cleaned = `0${cleaned.slice(2)}`;
  }
  if (!VN_PHONE_REGEX.test(cleaned)) {
    throw new Error(
      "Số điện thoại Việt Nam không hợp lệ (cần 10 chữ số bắt đầu bằng 03, 05, 07, 08, 09 hoặc +84).",
    );
  }
  return cleaned;
}

export function normalizeCustomerEmail(
  raw: string | null | undefined,
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length === 0) return null;
  const parsed = z.string().email().safeParse(trimmed);
  if (!parsed.success) {
    throw new Error("Địa chỉ email không hợp lệ.");
  }
  return trimmed;
}

const optionalNonNegInt = z
  .number()
  .int()
  .nonnegative()
  .finite()
  .nullable()
  .optional();

const optionalNonNegNumber = z
  .number()
  .nonnegative()
  .finite()
  .nullable()
  .optional();

export const createCustomerSchema = z
  .object({
    fullName: z.string().trim().min(1, "Họ tên không được để trống.").max(200),
    phone: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    sourceTag: z.enum(CUSTOMER_SOURCE_TAGS).default("MANUAL"),
    pipelineStage: z.enum(CUSTOMER_PIPELINE_STAGES).default("NEW_LEAD"),
    budgetMinVnd: optionalNonNegInt,
    budgetMaxVnd: optionalNonNegInt,
    preferredPropertyType: z
      .enum(CANONICAL_PROPERTY_TYPE_CODES)
      .nullable()
      .optional(),
    preferredAreaMinSqm: optionalNonNegNumber,
    preferredAreaMaxSqm: optionalNonNegNumber,
    preferredLocation: z.string().trim().max(300).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.budgetMinVnd != null &&
      data.budgetMaxVnd != null &&
      data.budgetMaxVnd < data.budgetMinVnd
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMaxVnd"],
        message: "Ngân sách tối đa không được nhỏ hơn ngân sách tối thiểu.",
      });
    }
    if (
      data.preferredAreaMinSqm != null &&
      data.preferredAreaMaxSqm != null &&
      data.preferredAreaMaxSqm < data.preferredAreaMinSqm
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredAreaMaxSqm"],
        message: "Diện tích tối đa không được nhỏ hơn diện tích tối thiểu.",
      });
    }
  });

export const updateCustomerSchema = z
  .object({
    fullName: z.string().trim().min(1).max(200).optional(),
    phone: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    sourceTag: z.enum(CUSTOMER_SOURCE_TAGS).optional(),
    pipelineStage: z.enum(CUSTOMER_PIPELINE_STAGES).optional(),
    budgetMinVnd: optionalNonNegInt,
    budgetMaxVnd: optionalNonNegInt,
    preferredPropertyType: z
      .enum(CANONICAL_PROPERTY_TYPE_CODES)
      .nullable()
      .optional(),
    preferredAreaMinSqm: optionalNonNegNumber,
    preferredAreaMaxSqm: optionalNonNegNumber,
    preferredLocation: z.string().trim().max(300).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

export const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().optional(),
  pipelineStage: z.enum(CUSTOMER_PIPELINE_STAGES).optional(),
  sourceTag: z.enum(CUSTOMER_SOURCE_TAGS).optional(),
  sortBy: z.enum(["updatedAt", "createdAt", "fullName"]).default("updatedAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export const createCustomerPropertyLinkSchema = z
  .object({
    status: z.enum(CUSTOMER_PROPERTY_STATUSES).default("INTERESTED"),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const updateCustomerPropertyLinkSchema = z
  .object({
    status: z.enum(CUSTOMER_PROPERTY_STATUSES).optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((obj) => obj.status !== undefined || obj.notes !== undefined, {
    message: "Cần cung cấp ít nhất status hoặc notes.",
  });

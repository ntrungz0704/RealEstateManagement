import { z } from "zod";

export const INTERACTION_TYPES = [
  "PHONE_CALL",
  "MESSAGE",
  "MEETING",
  "NOTE",
  "OTHER",
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const APPOINTMENT_STATUSES = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const TASK_STATUSES = ["OPEN", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const listInteractionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(INTERACTION_TYPES).optional(),
});

export const createInteractionSchema = z
  .object({
    type: z.enum(INTERACTION_TYPES),
    content: z
      .string()
      .trim()
      .min(1, "Nội dung không được để trống.")
      .max(5000),
    occurredAt: z.string().datetime().optional(),
    propertyId: z.string().min(1).nullable().optional(),
  })
  .strict();

export const updateInteractionSchema = z
  .object({
    type: z.enum(INTERACTION_TYPES).optional(),
    content: z.string().trim().min(1).max(5000).optional(),
    occurredAt: z.string().datetime().optional(),
    propertyId: z.string().min(1).nullable().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

export const listAppointmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  customerId: z.string().min(1).optional(),
  propertyId: z.string().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export const createAppointmentSchema = z
  .object({
    customerId: z.string().min(1, "Khách hàng là bắt buộc."),
    propertyId: z.string().min(1, "Bất động sản là bắt buộc."),
    scheduledAt: z
      .string()
      .datetime("Thời gian hẹn phải đúng định dạng ISO-8601."),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const updateAppointmentSchema = z
  .object({
    scheduledAt: z.string().datetime().optional(),
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

export const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  customerId: z.string().min(1).optional(),
  overdueOnly: z.coerce.boolean().optional(),
  dueTodayOnly: z.coerce.boolean().optional(),
});

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(1, "Tiêu đề không được để trống.").max(200),
    customerId: z.string().min(1, "Khách hàng là bắt buộc."),
    description: z.string().trim().max(5000).nullable().optional(),
    propertyId: z.string().min(1).nullable().optional(),
    dueAt: z.string().datetime().nullable().optional(),
    priority: z.enum(TASK_PRIORITIES).default("MEDIUM"),
  })
  .strict();

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    dueAt: z.string().datetime().nullable().optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    customerId: z.string().min(1).optional(),
    propertyId: z.string().min(1).nullable().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  AVAILABILITY_STATUSES,
  TRANSACTION_TYPES,
  VERIFICATION_STATUSES,
  type PropertyService,
} from "./property.service.js";

const idParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
});

const SORT_BY_FIELDS = [
  "updatedAt",
  "createdAt",
  "priceVnd",
  "areaSqm",
  "title",
] as const;

const SORT_ORDERS = ["asc", "desc"] as const;

const listQuerySchema = z
  .object({
    keyword: z.string().trim().max(200).optional(),
    ftsQuery: z.string().trim().max(500).optional(),
    transactionType: z.enum(TRANSACTION_TYPES).optional(),
    propertyTypeCode: z.string().trim().min(1).max(64).optional(),
    province: z.string().trim().max(100).optional(),
    district: z.string().trim().max(100).optional(),
    ward: z.string().trim().max(100).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    minArea: z.coerce.number().positive().optional(),
    maxArea: z.coerce.number().positive().optional(),
    availabilityStatus: z.enum(AVAILABILITY_STATUSES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
    sourceId: z.string().uuid("Mã nguồn hàng không hợp lệ.").optional(),
    sortBy: z.enum(SORT_BY_FIELDS).default("updatedAt"),
    sortOrder: z.enum(SORT_ORDERS).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(
    (d) =>
      d.minPrice === undefined ||
      d.maxPrice === undefined ||
      d.minPrice <= d.maxPrice,
    { message: "Giá tối thiểu không được lớn hơn giá tối đa." },
  )
  .refine(
    (d) =>
      d.minArea === undefined ||
      d.maxArea === undefined ||
      d.minArea <= d.maxArea,
    { message: "Diện tích tối thiểu không được lớn hơn diện tích tối đa." },
  );

const locationSchema = z
  .object({
    province: z.string().max(100).nullable().optional(),
    district: z.string().max(100).nullable().optional(),
    ward: z.string().max(100).nullable().optional(),
    street: z.string().max(150).nullable().optional(),
    fullAddress: z.string().max(500).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .nullable()
  .optional();

const customFieldSchema = z.object({
  fieldKey: z.string().trim().min(1).max(64),
  fieldValue: z.string().nullable(),
});

const createPropertySchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Tiêu đề bất động sản phải có ít nhất 3 ký tự.")
    .max(255, "Tiêu đề bất động sản tối đa 255 ký tự."),
  transactionType: z.enum(TRANSACTION_TYPES),
  propertyTypeCode: z.string().trim().min(1).max(64),
  priceVnd: z
    .number()
    .int("Giá VND phải là số nguyên.")
    .min(0, "Giá VND không được âm.")
    .nullable()
    .optional(),
  areaSqm: z
    .number()
    .positive("Diện tích (m²) phải lớn hơn 0.")
    .nullable()
    .optional(),
  availabilityStatus: z.enum(AVAILABILITY_STATUSES).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  sourceId: z
    .string()
    .uuid("Mã nguồn hàng không hợp lệ.")
    .nullable()
    .optional(),
  notes: z.string().max(10000).optional(),
  location: locationSchema,
  customFields: z.array(customFieldSchema).optional(),
});

const updatePropertySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Tiêu đề bất động sản phải có ít nhất 3 ký tự.")
      .max(255, "Tiêu đề bất động sản tối đa 255 ký tự.")
      .optional(),
    transactionType: z.enum(TRANSACTION_TYPES).optional(),
    propertyTypeCode: z.string().trim().min(1).max(64).optional(),
    priceVnd: z
      .number()
      .int("Giá VND phải là số nguyên.")
      .min(0, "Giá VND không được âm.")
      .nullable()
      .optional(),
    areaSqm: z
      .number()
      .positive("Diện tích (m²) phải lớn hơn 0.")
      .nullable()
      .optional(),
    availabilityStatus: z.enum(AVAILABILITY_STATUSES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
    sourceId: z
      .string()
      .uuid("Mã nguồn hàng không hợp lệ.")
      .nullable()
      .optional(),
    notes: z.string().max(10000).optional(),
    location: locationSchema,
    customFields: z.array(customFieldSchema).optional(),
    changeReason: z
      .string()
      .trim()
      .max(255, "Lý do thay đổi tối đa 255 ký tự.")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

export function registerPropertyRoutes(
  app: FastifyInstance,
  authService: AuthService,
  propertyService: PropertyService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/property-types",
    { preHandler: requireAuth },
    async (_request, reply) => {
      const types = await propertyService.listPropertyTypes();
      return reply.status(200).send({ ok: true, data: types });
    },
  );

  app.get(
    "/api/v1/properties",
    { preHandler: requireAuth },
    async (request, reply) => {
      const query = listQuerySchema.parse(request.query);
      const result = await propertyService.listProperties(query);
      return reply.status(200).send({ ok: true, data: result });
    },
  );

  app.get(
    "/api/v1/properties/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const property = await propertyService.getPropertyById(id);
      return reply.status(200).send({ ok: true, data: property });
    },
  );

  app.post(
    "/api/v1/properties",
    { preHandler: requireAuth },
    async (request, reply) => {
      const payload = createPropertySchema.parse(request.body);
      const property = await propertyService.createProperty(payload);
      return reply.status(201).send({ ok: true, data: property });
    },
  );

  app.patch(
    "/api/v1/properties/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const payload = updatePropertySchema.parse(request.body);
      const property = await propertyService.updateProperty(id, payload);
      return reply.status(200).send({ ok: true, data: property });
    },
  );

  app.delete(
    "/api/v1/properties/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      await propertyService.softDeleteProperty(id);
      return reply.status(200).send({ ok: true, data: { deleted: true } });
    },
  );
}

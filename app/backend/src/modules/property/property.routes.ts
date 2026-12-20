import ExcelJS from "exceljs";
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
    "/api/v1/properties/export-excel",
    { preHandler: requireAuth },
    async (request, reply) => {
      const rawQuery = request.query as Record<string, unknown>;
      const allowPii =
        rawQuery.includePii === "true" && rawQuery.piiConfirmed === "true";
      const query = listQuerySchema.parse(request.query);
      const allItems = [];
      let currentPage = 1;
      let totalPages = 1;
      do {
        const pageRes = await propertyService.listProperties({
          ...query,
          page: currentPage,
          pageSize: 100,
        });
        allItems.push(...pageRes.items);
        totalPages = pageRes.pagination.totalPages;
        currentPage += 1;
      } while (currentPage <= totalPages && allItems.length < 20000);
      const result = { items: allItems };

      const wb = new ExcelJS.Workbook();
      wb.creator = "RealEstateManagement";
      wb.created = new Date();
      const ws = wb.addWorksheet("Kho BĐS");

      const baseColumns: Array<{ header: string; key: string; width: number }> = [
        { header: "Mã BĐS", key: "code", width: 14 },
        { header: "Tiêu đề", key: "title", width: 36 },
        { header: "Giao dịch", key: "transactionType", width: 12 },
        { header: "Loại hình", key: "propertyType", width: 16 },
        { header: "Giá chào (VND)", key: "priceVnd", width: 18 },
        { header: "Đơn giá (VND/m²)", key: "unitPricePerSqm", width: 18 },
        { header: "Diện tích (m²)", key: "areaSqm", width: 14 },
        { header: "Phường / Xã", key: "ward", width: 20 },
        { header: "Tỉnh / TP", key: "province", width: 18 },
        { header: "Địa chỉ đầy đủ", key: "fullAddress", width: 42 },
        { header: "Mặt tiền (m)", key: "frontage", width: 12 },
        { header: "Số tầng", key: "floors", width: 10 },
        { header: "Hoa hồng", key: "commission", width: 16 },
        { header: "Trạng thái", key: "availabilityStatus", width: 14 },
        { header: "Xác minh", key: "verificationStatus", width: 14 },
        { header: "Ghi chú", key: "notes", width: 40 },
      ];

      if (allowPii) {
        baseColumns.splice(13, 0, {
          header: "Đầu chủ / Liên hệ (PII)",
          key: "ownerContact",
          width: 26,
        });
      }

      ws.columns = baseColumns;
      ws.getRow(1).font = { bold: true };

      for (const item of result.items) {
        const getCf = (key: string) =>
          item.customFields?.find((cf) => cf.fieldKey === key)?.fieldValue ?? "";
        const rowData: Record<string, unknown> = {
          code: item.code,
          title: item.title,
          transactionType: item.transactionType === "SALE" ? "Bán" : "Cho thuê",
          propertyType: item.propertyTypeCode,
          priceVnd: item.priceVnd ?? "",
          unitPricePerSqm: item.unitPricePerSqm ?? "",
          areaSqm: item.areaSqm ?? "",
          ward: item.location?.ward ?? item.location?.district ?? "",
          province: item.location?.province ?? "",
          fullAddress: item.location?.fullAddress ?? "",
          frontage: getCf("frontage_m"),
          floors: getCf("floors"),
          commission: getCf("commission_info"),
          availabilityStatus: item.availabilityStatus,
          verificationStatus: item.verificationStatus,
          notes: item.notes ?? "",
        };
        if (allowPii) {
          rowData.ownerContact = getCf("owner_manager_info");
        }
        ws.addRow(rowData);
      }

      const buffer = await wb.xlsx.writeBuffer();
      const dateTag = new Date().toISOString().slice(0, 10);
      return reply
        .header(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .header(
          "Content-Disposition",
          `attachment; filename="kho-bds-${dateTag}.xlsx"`,
        )
        .send(Buffer.from(buffer));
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

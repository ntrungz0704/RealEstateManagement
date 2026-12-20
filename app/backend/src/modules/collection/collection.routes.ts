import ExcelJS from "exceljs";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  CollectionError,
  type CollectionService,
} from "./collection.service.js";
import { UrlSecurityError } from "./url-security.js";

const scanSchema = z.object({
  url: z.string().min(1, "Vui lòng nhập URL."),
  sourceId: z.string().nullable().optional(),
});

const confirmCreateSchema = z.object({
  sourceUrl: z.string().min(1),
  sourceId: z.string().nullable().optional(),
  title: z.string().min(1, "Tiêu đề là bắt buộc."),
  transactionType: z.enum(["SALE", "RENT"]),
  propertyTypeCode: z.string().min(1),
  priceVnd: z.number().int().nonnegative().nullable().optional(),
  areaSqm: z.number().positive().nullable().optional(),
  province: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  ward: z.string().nullable().optional(),
  street: z.string().nullable().optional(),
  fullAddress: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  rawExtracted: z.record(z.unknown()).nullable().optional(),
  idempotencyKey: z.string().max(128).nullable().optional(),
});

const confirmLinkSchema = z.object({
  sourceUrl: z.string().min(1),
  sourceId: z.string().nullable().optional(),
  propertyId: z.string().min(1),
  rawExtracted: z.record(z.unknown()).nullable().optional(),
  normalizedPayload: z.record(z.unknown()).nullable().optional(),
  idempotencyKey: z.string().max(128).nullable().optional(),
});

const exportExcelSchema = z.object({
  items: z
    .array(
      z.object({
        sourceUrl: z.string().optional().default(""),
        title: z.string().optional().default(""),
        transactionType: z.string().optional().default("SALE"),
        propertyTypeCode: z.string().optional().default("HOUSE"),
        priceVnd: z.number().nullable().optional(),
        areaSqm: z.number().nullable().optional(),
        ward: z.string().nullable().optional(),
        province: z.string().nullable().optional(),
        fullAddress: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
      }),
    )
    .min(1, "Danh sách xuất Excel không được trống.")
    .max(50, "Tối đa 50 bất động sản mỗi lần xuất."),
});

export function registerCollectionRoutes(
  app: FastifyInstance,
  collectionService: CollectionService,
  authService: AuthService,
): void {
  const authGuard = createRequireAuth(authService);

  app.post(
    "/api/v1/collection/scan",
    { preHandler: authGuard },
    async (request, reply) => {
      const parsed = scanSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }

      try {
        const result = await collectionService.scanUrl(
          parsed.data.url,
          parsed.data.sourceId,
        );
        return reply.status(200).send({ ok: true, data: result });
      } catch (err: unknown) {
        if (err instanceof UrlSecurityError || err instanceof CollectionError) {
          return reply.status(err.statusCode).send({
            ok: false,
            error: { code: err.code, message: err.message },
          });
        }
        return reply.status(500).send({
          ok: false,
          error: {
            code: "COLLECTION_SCAN_FAILED",
            message: "Không thể thu thập dữ liệu từ URL này.",
          },
        });
      }
    },
  );

  app.post(
    "/api/v1/collection/confirm-create",
    { preHandler: authGuard },
    async (request, reply) => {
      const parsed = confirmCreateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }

      try {
        const result = await collectionService.confirmCreate(parsed.data);
        return reply.status(result.idempotentReplay ? 200 : 201).send({
          ok: true,
          data: result,
        });
      } catch (err: unknown) {
        if (err instanceof UrlSecurityError || err instanceof CollectionError) {
          return reply.status(err.statusCode).send({
            ok: false,
            error: { code: err.code, message: err.message },
          });
        }
        return reply.status(500).send({
          ok: false,
          error: {
            code: "COLLECTION_CREATE_FAILED",
            message: "Không thể tạo bất động sản mới từ dữ liệu thu thập.",
          },
        });
      }
    },
  );

  app.post(
    "/api/v1/collection/confirm-link",
    { preHandler: authGuard },
    async (request, reply) => {
      const parsed = confirmLinkSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }

      try {
        const result = await collectionService.confirmLink(parsed.data);
        return reply.status(result.idempotentReplay ? 200 : 201).send({
          ok: true,
          data: result,
        });
      } catch (err: unknown) {
        if (err instanceof UrlSecurityError || err instanceof CollectionError) {
          return reply.status(err.statusCode).send({
            ok: false,
            error: { code: err.code, message: err.message },
          });
        }
        return reply.status(500).send({
          ok: false,
          error: {
            code: "COLLECTION_LINK_FAILED",
            message: "Không thể liên kết nguồn với bất động sản hiện có.",
          },
        });
      }
    },
  );

  app.post(
    "/api/v1/collection/export-excel",
    { preHandler: authGuard },
    async (request, reply) => {
      const parsed = exportExcelSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }

      const wb = new ExcelJS.Workbook();
      wb.creator = "RealEstateManagement";
      wb.created = new Date();
      const ws = wb.addWorksheet("Quet_URL_Cong_Khai");

      ws.columns = [
        { header: "Tiêu đề", key: "title", width: 38 },
        { header: "Loại giao dịch", key: "transactionType", width: 14 },
        { header: "Loại hình", key: "propertyTypeCode", width: 16 },
        { header: "Giá (VND)", key: "priceVnd", width: 18 },
        { header: "Diện tích (m²)", key: "areaSqm", width: 14 },
        { header: "Phường / Xã", key: "ward", width: 20 },
        { header: "Tỉnh / TP", key: "province", width: 18 },
        { header: "Địa chỉ", key: "fullAddress", width: 42 },
        { header: "URL nguồn", key: "sourceUrl", width: 42 },
        { header: "Ghi chú", key: "notes", width: 36 },
      ];

      ws.getRow(1).font = { bold: true };

      for (const item of parsed.data.items) {
        ws.addRow({
          title: item.title,
          transactionType: item.transactionType === "RENT" ? "RENT" : "SALE",
          propertyTypeCode: item.propertyTypeCode,
          priceVnd: item.priceVnd ?? "",
          areaSqm: item.areaSqm ?? "",
          ward: item.ward ?? "",
          province: item.province ?? "",
          fullAddress: item.fullAddress ?? "",
          sourceUrl: item.sourceUrl,
          notes: item.notes ?? "",
        });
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
          `attachment; filename="quet-url-bds-${dateTag}.xlsx"`,
        )
        .send(Buffer.from(buffer));
    },
  );
}

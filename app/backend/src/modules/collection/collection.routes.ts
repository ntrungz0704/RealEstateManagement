import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  CollectionError,
  type CollectionService,
} from "./collection.service.js";
import {
  buildBatchScanExportWorkbook,
  buildScanExportWorkbook,
  type ScanExportPayload,
} from "./scanExport.service.js";
import { UrlSecurityError } from "./url-security.js";

const extensionIngestSchema = z.object({
  sourceUrl: z.string().url("URL nguồn không hợp lệ."),
  adapterId: z.string().min(1).max(64),
  adapterName: z.string().min(1).max(128),
  sourceId: z.string().nullable().optional(),
  extracted: z.object({
    sourceListingId: z.string().max(128).nullable().optional(),
    title: z.string().max(500).nullable().optional(),
    priceRaw: z.string().max(128).nullable().optional(),
    areaRaw: z.string().max(64).nullable().optional(),
    addressRaw: z.string().max(500).nullable().optional(),
    provinceRaw: z.string().max(128).nullable().optional(),
    districtRaw: z.string().max(128).nullable().optional(),
    wardRaw: z.string().max(128).nullable().optional(),
    transactionTypeRaw: z.string().max(64).nullable().optional(),
    propertyTypeRaw: z.string().max(64).nullable().optional(),
    description: z.string().max(10000).nullable().optional(),
    imageUrls: z.array(z.string().max(2048)).max(20).optional(),
  }),
});

const ALLOWED_LOCAL_ORIGINS = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
]);

function isAllowedExtensionOrigin(origin: string | undefined): boolean {
  // Fail closed: missing or empty Origin is rejected by default
  if (!origin || !origin.trim()) return false;
  if (ALLOWED_LOCAL_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (
      parsed.protocol === "chrome-extension:" ||
      parsed.protocol === "moz-extension:"
    ) {
      // Exact protocol + hostname only (no unexpected port/path)
      if (parsed.port || (parsed.pathname && parsed.pathname !== "/")) {
        return false;
      }
      const extId = parsed.hostname.toLowerCase();
      if (!/^[a-z0-9-]{8,64}$/.test(extId)) return false;

      // Fail closed when ALLOWED_EXTENSION_IDS is missing, empty, or invalid
      const allowlistRaw = process.env.ALLOWED_EXTENSION_IDS?.trim();
      if (!allowlistRaw) return false;
      const allowed = new Set(
        allowlistRaw
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter((s) => /^[a-z0-9-]{8,64}$/.test(s)),
      );
      if (allowed.size === 0) return false;
      return allowed.has(extId);
    }
    return false;
  } catch {
    return false;
  }
}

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
  approvedImageUrls: z.array(z.string().max(2048)).max(20).optional(),
  idempotencyKey: z.string().max(128).nullable().optional(),
});

const confirmLinkSchema = z.object({
  sourceUrl: z.string().min(1),
  sourceId: z.string().nullable().optional(),
  propertyId: z.string().min(1),
  rawExtracted: z.record(z.unknown()).nullable().optional(),
  normalizedPayload: z.record(z.unknown()).nullable().optional(),
  approvedImageUrls: z.array(z.string().max(2048)).max(20).optional(),
  idempotencyKey: z.string().max(128).nullable().optional(),
});

export function registerCollectionRoutes(
  app: FastifyInstance,
  collectionService: CollectionService,
  authService: AuthService,
): void {
  const authGuard = createRequireAuth(authService);

  app.post(
    "/api/v1/collection/extension-ingest",
    { preHandler: authGuard },
    async (request, reply) => {
      const origin = request.headers.origin;
      if (!isAllowedExtensionOrigin(origin)) {
        return reply.status(403).send({
          ok: false,
          error: {
            code: "FORBIDDEN_ORIGIN",
            message: "Origin không được phép gửi dữ liệu thu thập.",
          },
        });
      }

      const parsed = extensionIngestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Dữ liệu từ Browser Extension không hợp lệ.",
          },
        });
      }

      try {
        const result = await collectionService.ingestFromExtension(parsed.data);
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
            code: "EXTENSION_INGEST_FAILED",
            message: "Không thể xử lý dữ liệu từ Browser Extension.",
          },
        });
      }
    },
  );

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
          request.log.warn(
            {
              event: "collection_scan_error",
              code: err.code,
              statusCode: err.statusCode,
              upstreamStatus:
                err instanceof UrlSecurityError ? err.upstreamStatus : undefined,
              diagnostics:
                err instanceof UrlSecurityError ? err.diagnostics : undefined,
            },
            "Collection scan failed with classified error",
          );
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
    "/api/v1/collection/export-batch-xlsx",
    { preHandler: authGuard },
    async (request, reply) => {
      if (request.headers.origin && !isAllowedExtensionOrigin(request.headers.origin)) {
        return reply.status(403).send({
          ok: false,
          error: {
            code: "FORBIDDEN_ORIGIN",
            message: "Origin không được phép xuất Excel hàng loạt.",
          },
        });
      }

      const body = request.body as { items?: unknown[] } | null;
      if (!Array.isArray(body?.items) || body.items.length === 0) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Danh sách tin xuất Excel không được trống.",
          },
        });
      }
      if (body.items.length > 50) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "BATCH_LIMIT_EXCEEDED",
            message: "Mỗi lần xuất L2 tối đa 50 tin đăng.",
          },
        });
      }

      const normalizedItems: ScanExportPayload[] = [];
      for (const raw of body.items) {
        if (!raw || typeof raw !== "object") continue;
        const item = raw as Record<string, unknown>;
        const title = typeof item.title === "string" ? item.title.trim() : "";
        const sourceUrl = typeof item.sourceUrl === "string" ? item.sourceUrl.trim() : "";
        if (!title || !sourceUrl) continue;
        normalizedItems.push({
          sourceUrl,
          sourceWebsite: typeof item.sourceWebsite === "string" ? item.sourceWebsite : null,
          sourceListingId: typeof item.sourceListingId === "string" ? item.sourceListingId : null,
          adapterName: typeof item.adapterName === "string" ? item.adapterName : null,
          title,
          transactionType: typeof item.transactionType === "string" ? item.transactionType : null,
          propertyTypeCode: typeof item.propertyTypeCode === "string" ? item.propertyTypeCode : null,
          priceVnd: typeof item.priceVnd === "number" || typeof item.priceVnd === "string" ? item.priceVnd : null,
          areaSqm: typeof item.areaSqm === "number" || typeof item.areaSqm === "string" ? item.areaSqm : null,
          ward: typeof item.ward === "string" ? item.ward : null,
          district: typeof item.district === "string" ? item.district : null,
          province: typeof item.province === "string" ? item.province : null,
          fullAddress: typeof item.fullAddress === "string" ? item.fullAddress : null,
          notes: typeof item.notes === "string" ? item.notes : null,
          imageUrls: Array.isArray(item.imageUrls)
            ? (item.imageUrls as unknown[]).filter((u): u is string => typeof u === "string")
            : [],
          rawExtracted:
            item.rawExtracted && typeof item.rawExtracted === "object"
              ? (item.rawExtracted as Record<string, unknown>)
              : null,
        });
      }

      if (normalizedItems.length === 0) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Không có tin hợp lệ nào (thiếu tiêu đề hoặc URL nguồn).",
          },
        });
      }

      const buf = await buildBatchScanExportWorkbook(normalizedItems);
      const datePart = new Date().toISOString().slice(0, 10);
      const fileName = `RealEstate_L2_Batch_${datePart}_${normalizedItems.length}tin.xlsx`;
      reply.header(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      reply.header("Content-Disposition", `attachment; filename="${fileName}"`);
      return reply.status(200).send(buf);
    },
  );

  app.post(
    "/api/v1/collection/export-xlsx",
    { preHandler: authGuard },
    async (request, reply) => {
      const body = request.body as Record<string, unknown> | null;
      const title = typeof body?.title === "string" ? body.title.trim() : "";
      const sourceUrl =
        typeof body?.sourceUrl === "string" ? body.sourceUrl.trim() : "";
      if (!title || !sourceUrl) {
        return reply.status(400).send({
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Thiếu tiêu đề hoặc URL nguồn để xuất Excel.",
          },
        });
      }

      const rawEvidence = Array.isArray(body?.evidence)
        ? (body.evidence as unknown[])
            .filter(
              (item): item is Record<string, unknown> =>
                Boolean(item) && typeof item === "object",
            )
            .map((item) => ({
              field: typeof item.field === "string" ? item.field : "",
              value:
                typeof item.value === "string"
                  ? item.value
                  : item.value === null
                    ? null
                    : String(item.value ?? ""),
              method: typeof item.method === "string" ? item.method : "",
              sourceLocation:
                typeof item.sourceLocation === "string"
                  ? item.sourceLocation
                  : undefined,
            }))
            .filter((item) => item.field.length > 0 && item.method.length > 0)
        : [];

      const buf = await buildScanExportWorkbook({
        sourceUrl,
        canonicalUrl:
          typeof body?.canonicalUrl === "string" ? body.canonicalUrl : null,
        sourceWebsite:
          typeof body?.sourceWebsite === "string" ? body.sourceWebsite : null,
        sourceListingId:
          typeof body?.sourceListingId === "string"
            ? body.sourceListingId
            : null,
        adapterName:
          typeof body?.adapterName === "string" ? body.adapterName : null,
        title,
        transactionType:
          typeof body?.transactionType === "string"
            ? body.transactionType
            : null,
        propertyTypeCode:
          typeof body?.propertyTypeCode === "string"
            ? body.propertyTypeCode
            : null,
        priceVnd:
          typeof body?.priceVnd === "number" ||
          typeof body?.priceVnd === "string"
            ? body.priceVnd
            : null,
        areaSqm:
          typeof body?.areaSqm === "number" || typeof body?.areaSqm === "string"
            ? body.areaSqm
            : null,
        province: typeof body?.province === "string" ? body.province : null,
        district: typeof body?.district === "string" ? body.district : null,
        ward: typeof body?.ward === "string" ? body.ward : null,
        fullAddress:
          typeof body?.fullAddress === "string" ? body.fullAddress : null,
        notes: typeof body?.notes === "string" ? body.notes : null,
        imageUrls: Array.isArray(body?.imageUrls)
          ? (body.imageUrls as unknown[]).filter(
              (u): u is string => typeof u === "string",
            )
          : [],
        rawExtracted:
          body?.rawExtracted && typeof body.rawExtracted === "object"
            ? (body.rawExtracted as Record<string, unknown>)
            : null,
        evidence: rawEvidence,
      });

      const datePart = new Date().toISOString().slice(0, 10);
      const fileName = `RealEstate_Scan_${datePart}.xlsx`;
      reply.header(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      reply.header(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      return reply.status(200).send(buf);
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
          request.log.warn(
            {
              event: "collection_scan_error",
              code: err.code,
              statusCode: err.statusCode,
              upstreamStatus:
                err instanceof UrlSecurityError ? err.upstreamStatus : undefined,
              diagnostics:
                err instanceof UrlSecurityError ? err.diagnostics : undefined,
            },
            "Collection scan failed with classified error",
          );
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
          request.log.warn(
            {
              event: "collection_scan_error",
              code: err.code,
              statusCode: err.statusCode,
              upstreamStatus:
                err instanceof UrlSecurityError ? err.upstreamStatus : undefined,
              diagnostics:
                err instanceof UrlSecurityError ? err.diagnostics : undefined,
            },
            "Collection scan failed with classified error",
          );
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
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  IMAGE_ROLES,
  IMAGE_STATUSES,
  type PropertyImageService,
} from "./propertyImage.service.js";
import { ImageFetchError } from "./imageFetch.service.js";
import type { ImageRecoveryService } from "./imageRecovery.service.js";
import type { ThumbnailCacheService } from "./thumbnailCache.service.js";

const thumbnailQuerySchema = z.object({
  variant: z.enum(["list", "detail"]).default("detail"),
});

const propertyParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
});

const imageParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
  imageId: z.string().uuid("Mã hình ảnh không hợp lệ."),
});

const batchThumbnailsSchema = z.object({
  propertyIds: z.array(z.string().uuid()).max(200),
});

const setPrimarySchema = z.object({
  recordSource: z.enum(["LOCAL_MEDIA", "IMAGE_REF"]),
});

const patchImageRefSchema = z.object({
  displayOrder: z.number().int().min(0).max(1000).optional(),
  imageRole: z.enum(IMAGE_ROLES).optional(),
  status: z.enum(IMAGE_STATUSES).optional(),
  displayPermission: z.enum(["ALLOWED", "PERMISSION_REQUIRED", "DENIED"]).optional(),
});

export function registerPropertyImageRoutes(
  app: FastifyInstance,
  authService: AuthService,
  propertyImageService: PropertyImageService,
  thumbnailCacheService?: ThumbnailCacheService,
  imageRecoveryService?: ImageRecoveryService,
): void {
  const requireAuth = createRequireAuth(authService);

  // Unified gallery list (local media + external references with provenance & permission flags)
  app.get(
    "/api/v1/properties/:id/images",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = propertyParamSchema.parse(request.params);
      const items = await propertyImageService.listPropertyImages(id);
      return reply.status(200).send({ ok: true, data: items });
    },
  );

  // Batch primary thumbnails for Property List / Shortlist (eliminates N+1)
  app.post(
    "/api/v1/properties/thumbnails/batch",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { propertyIds } = batchThumbnailsSchema.parse(request.body);
      const thumbnails =
        await propertyImageService.getPrimaryThumbnailsBatch(propertyIds);
      return reply.status(200).send({ ok: true, data: thumbnails });
    },
  );

  // Set primary image
  app.patch(
    "/api/v1/properties/:id/images/:imageId/primary",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, imageId } = imageParamSchema.parse(request.params);
      const { recordSource } = setPrimarySchema.parse(request.body);
      await propertyImageService.setPrimaryImage(id, imageId, recordSource);
      return reply.status(200).send({ ok: true, data: { updated: true } });
    },
  );

  // Update image reference role / order / status
  app.patch(
    "/api/v1/properties/:id/images/:imageId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, imageId } = imageParamSchema.parse(request.params);
      const patch = patchImageRefSchema.parse(request.body);
      await propertyImageService.updateImageReference(id, imageId, patch);
      return reply.status(200).send({ ok: true, data: { updated: true } });
    },
  );

  // Remove external image reference (soft-remove)
  app.delete(
    "/api/v1/properties/:id/images/:imageId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, imageId } = imageParamSchema.parse(request.params);
      await propertyImageService.removeImageReference(id, imageId);
      return reply.status(200).send({ ok: true, data: { deleted: true } });
    },
  );

  // Permission-gated WebP thumbnail endpoint (persisted image ID only, never arbitrary URL)
  app.get(
    "/api/v1/properties/:id/images/:imageId/thumbnail",
    { preHandler: requireAuth },
    async (request, reply) => {
      if (!thumbnailCacheService) {
        return reply.status(503).send({
          ok: false,
          error: {
            code: "THUMBNAIL_SERVICE_UNAVAILABLE",
            message: "Dịch vụ tạo thumbnail chưa được kích hoạt.",
          },
        });
      }
      const { id, imageId } = imageParamSchema.parse(request.params);
      const { variant } = thumbnailQuerySchema.parse(request.query);
      try {
        const result = await thumbnailCacheService.getOrCreateThumbnail({
          propertyId: id,
          imageId,
          variant,
        });
        reply.header("Content-Type", result.mimeType);
        reply.header("Cache-Control", "no-store, no-cache, must-revalidate");
        reply.header("Pragma", "no-cache");
        reply.header("X-Thumbnail-Cache", result.cacheHit ? "HIT" : "MISS");
        return reply.status(200).send(result.buffer);
      } catch (err) {
        if (err instanceof ImageFetchError) {
          return reply.status(err.statusCode).send({
            ok: false,
            error: { code: err.code, message: err.message },
          });
        }
        return reply.status(502).send({
          ok: false,
          error: {
            code: "SOURCE_UNAVAILABLE",
            message: "Không thể tạo thumbnail cho hình ảnh này.",
          },
        });
      }
    },
  );

  // WP-IMAGE-01I: Real DB-backed Image Coverage & Quality Metrics
  app.get(
    "/api/v1/images/coverage",
    { preHandler: requireAuth },
    async (_request, reply) => {
      if (!imageRecoveryService) {
        return reply.status(503).send({
          ok: false,
          error: { code: "RECOVERY_SERVICE_UNAVAILABLE", message: "Dịch vụ kiểm kê ảnh chưa sẵn sàng." },
        });
      }
      const metrics = await imageRecoveryService.getCoverageMetrics();
      return reply.status(200).send({ ok: true, data: metrics });
    },
  );

  // WP-IMAGE-01H: Read-only dry-run legacy inventory analysis
  app.post(
    "/api/v1/images/recovery/analyze",
    { preHandler: requireAuth },
    async (request, reply) => {
      if (!imageRecoveryService) {
        return reply.status(503).send({
          ok: false,
          error: { code: "RECOVERY_SERVICE_UNAVAILABLE", message: "Dịch vụ khôi phục ảnh chưa sẵn sàng." },
        });
      }
      const body = z
        .object({
          limit: z.number().int().min(1).max(500).optional(),
          offset: z.number().int().min(0).optional(),
          domain: z.string().max(255).optional(),
        })
        .parse(request.body ?? {});
      const result = await imageRecoveryService.analyzeLegacyInventory(body);
      return reply.status(200).send({ ok: true, data: result });
    },
  );

  // WP-IMAGE-01H: Bounded, idempotent legacy batch recovery (defaults to dryRun: true)
  app.post(
    "/api/v1/images/recovery/batch",
    { preHandler: requireAuth },
    async (request, reply) => {
      if (!imageRecoveryService) {
        return reply.status(503).send({
          ok: false,
          error: { code: "RECOVERY_SERVICE_UNAVAILABLE", message: "Dịch vụ khôi phục ảnh chưa sẵn sàng." },
        });
      }
      const body = z
        .object({
          dryRun: z.boolean().default(true),
          limit: z.number().int().min(1).max(500).optional(),
          offset: z.number().int().min(0).optional(),
          domain: z.string().max(255).optional(),
        })
        .parse(request.body ?? {});
      const result = await imageRecoveryService.recoverBatch(body);
      return reply.status(200).send({ ok: true, data: result });
    },
  );
}

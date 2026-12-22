import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  IMAGE_ROLES,
  IMAGE_STATUSES,
  type PropertyImageService,
} from "./propertyImage.service.js";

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
});

export function registerPropertyImageRoutes(
  app: FastifyInstance,
  authService: AuthService,
  propertyImageService: PropertyImageService,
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
}

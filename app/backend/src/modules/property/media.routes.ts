import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import type { MediaService } from "./media.service.js";
import { MediaSecurityError } from "./mediaStorage.js";

const propertyParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
});

const mediaParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
  mediaId: z.string().uuid("Mã phương tiện không hợp lệ."),
});

export function registerMediaRoutes(
  app: FastifyInstance,
  authService: AuthService,
  mediaService: MediaService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/properties/:id/media",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = propertyParamSchema.parse(request.params);
      const items = await mediaService.listMedia(id);
      return reply.status(200).send({ ok: true, data: items });
    },
  );

  app.post(
    "/api/v1/properties/:id/media",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = propertyParamSchema.parse(request.params);
      const part = await request.file();
      if (!part) {
        throw new MediaSecurityError(
          "MISSING_FILE",
          400,
          "Vui lòng chọn tệp để tải lên.",
        );
      }
      const buffer = await part.toBuffer();
      const categoryField = part.fields.category;
      const category =
        categoryField && "value" in categoryField
          ? String(categoryField.value)
          : "GENERAL";
      const isPrimaryField = part.fields.isPrimary;
      const isPrimary =
        isPrimaryField && "value" in isPrimaryField
          ? String(isPrimaryField.value) === "true"
          : false;

      const media = await mediaService.uploadMedia(
        id,
        buffer,
        part.filename,
        category,
        isPrimary,
      );
      return reply.status(201).send({ ok: true, data: media });
    },
  );

  app.get(
    "/api/v1/properties/:id/media/:mediaId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, mediaId } = mediaParamSchema.parse(request.params);
      const { buffer, mimeType, fileName } = await mediaService.getMediaFile(
        id,
        mediaId,
      );
      reply.header("Content-Type", mimeType);
      reply.header(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(fileName)}"`,
      );
      return reply.status(200).send(buffer);
    },
  );

  app.delete(
    "/api/v1/properties/:id/media/:mediaId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, mediaId } = mediaParamSchema.parse(request.params);
      await mediaService.deleteMedia(id, mediaId);
      return reply.status(200).send({ ok: true, data: { deleted: true } });
    },
  );
}

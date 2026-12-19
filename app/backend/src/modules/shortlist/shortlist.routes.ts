import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  ShortlistService,
  ShortlistServiceError,
} from "./shortlist.service.js";

const addShortlistSchema = z.object({
  propertyId: z.string().trim().min(1, "Mã bất động sản là bắt buộc."),
  note: z.string().nullable().optional(),
});

const updateShortlistNoteSchema = z.object({
  note: z.string().nullable(),
});

function handleShortlistError(err: unknown, reply: FastifyReply) {
  if (err instanceof ShortlistServiceError) {
    return reply.status(err.statusCode).send({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }
  throw err;
}

export function registerShortlistRoutes(
  app: FastifyInstance,
  authService: AuthService,
  shortlistService: ShortlistService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/shortlist",
    { preHandler: [requireAuth] },
    async () => {
      const items = await shortlistService.list();
      return { items };
    },
  );

  app.post(
    "/api/v1/shortlist",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = addShortlistSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        const item = await shortlistService.add(
          parsed.data.propertyId,
          parsed.data.note,
        );
        return reply.status(201).send({ item });
      } catch (err) {
        return handleShortlistError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/shortlist/:propertyId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { propertyId } = request.params as { propertyId: string };
      const parsed = updateShortlistNoteSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        const item = await shortlistService.updateNote(
          propertyId,
          parsed.data.note,
        );
        return reply.status(200).send({ item });
      } catch (err) {
        return handleShortlistError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/shortlist/:propertyId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { propertyId } = request.params as { propertyId: string };
      try {
        await shortlistService.remove(propertyId);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleShortlistError(err, reply);
      }
    },
  );
}
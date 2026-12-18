import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { DuplicateError, DuplicateService } from "./duplicate.service.js";

const mergeBodySchema = z.object({
  candidateId: z.string().min(1).optional().nullable(),
  sourcePropertyId: z.string().min(1).optional().nullable(),
  targetPropertyId: z.string().min(1),
});

const undoBodySchema = z.object({
  reason: z.string().max(500).optional().nullable(),
});

export function registerDuplicateRoutes(app: FastifyInstance, service: DuplicateService) {
  app.get("/api/v1/duplicates/candidates", async (request, reply) => {
    const query = request.query as { status?: string };
    const items = await service.listCandidates(query.status);
    return reply.send({ items });
  });

  app.post("/api/v1/duplicates/candidates/:id/dismiss", async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const updated = await service.dismissCandidate(id);
      return reply.send({ item: updated });
    } catch (err) {
      if (err instanceof DuplicateError) {
        return reply.status(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/v1/duplicates/merge", async (request, reply) => {
    const parsed = mergeBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "VALIDATION_ERROR", message: "Dữ liệu gộp trùng lặp không hợp lệ." });
    }
    try {
      const merged = await service.mergeDuplicate(parsed.data);
      return reply.status(200).send({ item: merged });
    } catch (err) {
      if (err instanceof DuplicateError) {
        return reply.status(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.get("/api/v1/duplicates/history", async (_request, reply) => {
    const items = await service.listMergeHistory();
    return reply.send({ items });
  });

  app.post("/api/v1/duplicates/history/:id/undo", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = undoBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: "VALIDATION_ERROR", message: "Lý do hoàn tác không hợp lệ." });
    }
    try {
      const undone = await service.undoMerge(id, parsed.data.reason);
      return reply.send({ item: undone });
    } catch (err) {
      if (err instanceof DuplicateError) {
        return reply.status(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}

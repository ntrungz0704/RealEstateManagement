import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import type { HistoryService } from "./history.service.js";

const idParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export function registerHistoryRoutes(
  app: FastifyInstance,
  authService: AuthService,
  historyService: HistoryService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/properties/:id/history",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const query = listQuerySchema.parse(request.query);
      const result = await historyService.listPropertyHistory(
        id,
        query.page,
        query.pageSize,
      );
      return reply.status(200).send({ ok: true, data: result });
    },
  );
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import type { NaturalLanguageSearchService } from "./naturalLanguageSearch.service.js";

const parseBodySchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập câu tìm kiếm.")
    .max(500, "Câu tìm kiếm tối đa 500 ký tự."),
});

export function registerNaturalLanguageSearchRoutes(
  app: FastifyInstance,
  authService: AuthService,
  nlSearchService: NaturalLanguageSearchService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.post(
    "/api/v1/properties/search/parse",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { query } = parseBodySchema.parse(request.body);
      const result = await nlSearchService.parseQuery(query);
      return reply.status(200).send({ ok: true, data: result });
    },
  );
}

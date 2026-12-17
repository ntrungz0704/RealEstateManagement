import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";

const searchQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(""),
});

/**
 * PBI-002 Global Search API Shell.
 * Protected by PBI-001 authentication. Returns empty structured arrays until
 * searchable business modules (Properties, Sources, Customers) are implemented.
 */
export function registerSearchRoutes(
  app: FastifyInstance,
  authService: AuthService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get("/api/v1/search", { preHandler: [requireAuth] }, async (request) => {
    const { q } = searchQuerySchema.parse(request.query);
    return {
      data: {
        query: q,
        properties: [],
        customers: [],
        sources: [],
      },
    };
  });
}

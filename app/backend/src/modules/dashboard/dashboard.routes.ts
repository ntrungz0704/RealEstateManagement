import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import { DashboardService } from "./dashboard.service.js";

const dashboardQuerySchema = z.object({
  tzOffsetMinutes: z.coerce.number().int().min(-720).max(840).default(420),
});

export function registerDashboardRoutes(
  app: FastifyInstance,
  authService: AuthService,
  dashboardService: DashboardService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/dashboard/summary",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = dashboardQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: "Tham số múi giờ không hợp lệ.",
          },
        });
      }
      return dashboardService.getSummary(
        new Date(),
        parsed.data.tzOffsetMinutes,
      );
    },
  );
}

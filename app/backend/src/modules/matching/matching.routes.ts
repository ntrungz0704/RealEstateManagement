import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import { AppError } from "../../core/errors/errorHandler.js";
import {
  DEFAULT_FIT_WEIGHTS,
  type MatchingService,
} from "./matching.service.js";

const querySchema = z.object({
  propertyIds: z.string().optional(),
});

export function registerMatchingRoutes(
  app: FastifyInstance,
  matchingService: MatchingService,
  authService: AuthService,
): void {
  const authGuard = createRequireAuth(authService);

  app.get(
    "/api/v1/matching/customers/:customerId/properties",
    { preHandler: authGuard },
    async (request) => {
      const { customerId } = request.params as { customerId: string };
      const parsed = querySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Tham số truy vấn không hợp lệ.");
      }
      const propertyIds = parsed.data.propertyIds
        ? parsed.data.propertyIds
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

      const data = await matchingService.evaluateForCustomer(
        customerId,
        propertyIds,
        DEFAULT_FIT_WEIGHTS,
      );
      return { data };
    },
  );

  app.get(
    "/api/v1/matching/customers/:customerId/properties/:propertyId",
    { preHandler: authGuard },
    async (request) => {
      const { customerId, propertyId } = request.params as {
        customerId: string;
        propertyId: string;
      };
      const data = await matchingService.evaluateForCustomer(
        customerId,
        [propertyId],
        DEFAULT_FIT_WEIGHTS,
      );
      const item = data.results[0];
      if (!item) {
        throw new AppError(
          404,
          "PROPERTY_NOT_FOUND",
          "Không tìm thấy bất động sản để đánh giá độ phù hợp.",
        );
      }
      return {
        data: {
          customer: data.customer,
          weights: data.weights,
          result: item,
        },
      };
    },
  );
}

import type { FastifyInstance } from "fastify";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";
import {
  createDealSchema,
  listDealsQuerySchema,
  transitionDealStatusSchema,
  updateDealSchema,
} from "./deal.schemas.js";
import type { DealService } from "./deal.service.js";

export function registerDealRoutes(
  app: FastifyInstance,
  authService: AuthService,
  dealService: DealService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get("/api/v1/deals", { preHandler: requireAuth }, async (req, reply) => {
    const query = listDealsQuerySchema.parse(req.query);
    const data = await dealService.listDeals(query);
    return reply.status(200).send({ ok: true, data });
  });

  app.post("/api/v1/deals", { preHandler: requireAuth }, async (req, reply) => {
    const body = createDealSchema.parse(req.body);
    const data = await dealService.createDeal(body);
    return reply.status(201).send({ ok: true, data });
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/deals/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      const data = await dealService.getDealById(req.params.id);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/deals/:id/history",
    { preHandler: requireAuth },
    async (req, reply) => {
      const data = await dealService.getDealHistory(req.params.id);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/v1/deals/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      const body = updateDealSchema.parse(req.body);
      const data = await dealService.updateDeal(req.params.id, body);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/v1/deals/:id/status",
    { preHandler: requireAuth },
    async (req, reply) => {
      const body = transitionDealStatusSchema.parse(req.body);
      const data = await dealService.transitionDealStatus(req.params.id, body);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/deals/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      await dealService.softDeleteDeal(req.params.id);
      return reply.status(200).send({ ok: true });
    },
  );
}

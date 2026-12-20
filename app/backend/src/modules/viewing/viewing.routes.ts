import type { FastifyInstance } from "fastify";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";
import {
  createViewingSchema,
  listViewingsQuerySchema,
  updateViewingSchema,
} from "./viewing.schemas.js";
import type { ViewingService } from "./viewing.service.js";

export function registerViewingRoutes(
  app: FastifyInstance,
  authService: AuthService,
  viewingService: ViewingService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/viewings",
    { preHandler: requireAuth },
    async (req, reply) => {
      const query = listViewingsQuerySchema.parse(req.query);
      const data = await viewingService.listViewings(query);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.post(
    "/api/v1/viewings",
    { preHandler: requireAuth },
    async (req, reply) => {
      const body = createViewingSchema.parse(req.body);
      const data = await viewingService.createViewing(body);
      return reply.status(201).send({ ok: true, data });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/viewings/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      const data = await viewingService.getViewingById(req.params.id);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/v1/viewings/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      const body = updateViewingSchema.parse(req.body);
      const data = await viewingService.updateViewing(req.params.id, body);
      return reply.status(200).send({ ok: true, data });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/viewings/:id",
    { preHandler: requireAuth },
    async (req, reply) => {
      await viewingService.softDeleteViewing(req.params.id);
      return reply.status(200).send({ ok: true });
    },
  );
}

import type { FastifyInstance } from "fastify";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";
import {
  createAppointmentSchema,
  createInteractionSchema,
  createTaskSchema,
  listAppointmentsQuerySchema,
  listInteractionsQuerySchema,
  listTasksQuerySchema,
  updateAppointmentSchema,
  updateInteractionSchema,
  updateTaskSchema,
} from "./followup.schemas.js";
import { FollowUpService, FollowUpServiceError } from "./followup.service.js";

function handleFollowUpError(
  err: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (err instanceof FollowUpServiceError) {
    return reply.status(err.statusCode).send({
      error: { code: err.code, message: err.message },
    });
  }
  throw err;
}

export function registerFollowUpRoutes(
  app: FastifyInstance,
  authService: AuthService,
  followUpService: FollowUpService,
): void {
  const requireAuth = createRequireAuth(authService);

  // Interactions
  app.get(
    "/api/v1/customers/:id/interactions",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = listInteractionsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Tham số không hợp lệ.",
          },
        });
      }
      return followUpService.listInteractions(id, parsed.data);
    },
  );

  app.post(
    "/api/v1/customers/:id/interactions",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = createInteractionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        const created = await followUpService.createInteraction(
          id,
          parsed.data,
        );
        return reply.status(201).send(created);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/customers/:id/interactions/:interactionId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, interactionId } = request.params as {
        id: string;
        interactionId: string;
      };
      const parsed = updateInteractionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        return await followUpService.updateInteraction(
          id,
          interactionId,
          parsed.data,
        );
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/customers/:id/interactions/:interactionId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, interactionId } = request.params as {
        id: string;
        interactionId: string;
      };
      try {
        await followUpService.deleteInteraction(id, interactionId);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  // Appointments
  app.get(
    "/api/v1/appointments",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = listAppointmentsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Tham số không hợp lệ.",
          },
        });
      }
      return followUpService.listAppointments(parsed.data);
    },
  );

  app.post(
    "/api/v1/appointments",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = createAppointmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        const created = await followUpService.createAppointment(parsed.data);
        return reply.status(201).send(created);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.get(
    "/api/v1/appointments/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        return await followUpService.getAppointmentById(id);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/appointments/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateAppointmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        return await followUpService.updateAppointment(id, parsed.data);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/appointments/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        await followUpService.deleteAppointment(id);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  // Tasks
  app.get(
    "/api/v1/tasks",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = listTasksQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Tham số không hợp lệ.",
          },
        });
      }
      return followUpService.listTasks(parsed.data);
    },
  );

  app.post(
    "/api/v1/tasks",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = createTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        const created = await followUpService.createTask(parsed.data);
        return reply.status(201).send(created);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.get(
    "/api/v1/tasks/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        return await followUpService.getTaskById(id);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/tasks/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.",
          },
        });
      }
      try {
        return await followUpService.updateTask(id, parsed.data);
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/tasks/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        await followUpService.deleteTask(id);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleFollowUpError(err, reply);
      }
    },
  );
}

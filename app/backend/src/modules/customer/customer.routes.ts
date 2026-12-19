import type { FastifyInstance } from "fastify";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";
import {
  createCustomerPropertyLinkSchema,
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerPropertyLinkSchema,
  updateCustomerSchema,
} from "./customer.schemas.js";
import { CustomerService, CustomerServiceError } from "./customer.service.js";

function handleCustomerError(
  err: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (err instanceof CustomerServiceError) {
    return reply.status(err.statusCode).send({
      error: { code: err.code, message: err.message },
    });
  }
  throw err;
}

export function registerCustomerRoutes(
  app: FastifyInstance,
  authService: AuthService,
  customerService: CustomerService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/customers",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = listCustomersQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Tham số truy vấn không hợp lệ.",
          },
        });
      }
      return customerService.list(parsed.data);
    },
  );

  app.post(
    "/api/v1/customers",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = createCustomerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Dữ liệu khách hàng không hợp lệ.",
          },
        });
      }
      try {
        const created = await customerService.create(parsed.data);
        return reply.status(201).send(created);
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.get(
    "/api/v1/customers/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        return await customerService.getById(id);
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/customers/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateCustomerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Dữ liệu cập nhật không hợp lệ.",
          },
        });
      }
      try {
        return await customerService.update(id, parsed.data);
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/customers/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        await customerService.softDelete(id);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.post(
    "/api/v1/customers/:id/properties/:propertyId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, propertyId } = request.params as {
        id: string;
        propertyId: string;
      };
      const parsed = createCustomerPropertyLinkSchema.safeParse(
        request.body ?? {},
      );
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Dữ liệu liên kết không hợp lệ.",
          },
        });
      }
      try {
        const link = await customerService.linkProperty(
          id,
          propertyId,
          parsed.data,
        );
        return reply.status(201).send(link);
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.patch(
    "/api/v1/customers/:id/properties/:propertyId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, propertyId } = request.params as {
        id: string;
        propertyId: string;
      };
      const parsed = updateCustomerPropertyLinkSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Dữ liệu cập nhật liên kết không hợp lệ.",
          },
        });
      }
      try {
        return await customerService.updatePropertyLink(
          id,
          propertyId,
          parsed.data,
        );
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );

  app.delete(
    "/api/v1/customers/:id/properties/:propertyId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, propertyId } = request.params as {
        id: string;
        propertyId: string;
      };
      try {
        await customerService.unlinkProperty(id, propertyId);
        return reply.status(200).send({ deleted: true });
      } catch (err) {
        return handleCustomerError(err, reply);
      }
    },
  );
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import { VERIFICATION_STATUSES } from "./property.service.js";
import { type VerificationService } from "./verification.service.js";
import { VERIFICATION_GROUPS } from "./verificationConstants.js";

const propertyParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
});

const groupParamSchema = z.object({
  id: z.string().uuid("Mã bất động sản không hợp lệ."),
  group: z.enum(VERIFICATION_GROUPS),
});

const updateGroupBodySchema = z
  .object({
    status: z.enum(VERIFICATION_STATUSES).optional(),
    note: z.string().max(5000, "Ghi chú tối đa 5000 ký tự.").optional(),
    reverify: z.boolean().optional(),
    changeReason: z
      .string()
      .trim()
      .max(255, "Lý do thay đổi tối đa 255 ký tự.")
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.status !== undefined ||
      data.note !== undefined ||
      data.reverify === true,
    {
      message: "Cần cung cấp trạng thái, ghi chú hoặc thao tác xác minh lại.",
    },
  );

const updateOverallBodySchema = z
  .object({
    verificationStatus: z.enum(VERIFICATION_STATUSES),
    changeReason: z
      .string()
      .trim()
      .max(255, "Lý do thay đổi tối đa 255 ký tự.")
      .optional(),
  })
  .strict();

export function registerVerificationRoutes(
  app: FastifyInstance,
  authService: AuthService,
  verificationService: VerificationService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get(
    "/api/v1/properties/:id/verification",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = propertyParamSchema.parse(request.params);
      const detail = await verificationService.getPropertyVerification(id);
      return reply.status(200).send({ ok: true, data: detail });
    },
  );

  app.patch(
    "/api/v1/properties/:id/verification/:group",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id, group } = groupParamSchema.parse(request.params);
      const payload = updateGroupBodySchema.parse(request.body);
      const detail = await verificationService.updateVerificationGroup(
        id,
        group,
        payload,
      );
      return reply.status(200).send({ ok: true, data: detail });
    },
  );

  app.patch(
    "/api/v1/properties/:id/verification",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = propertyParamSchema.parse(request.params);
      const payload = updateOverallBodySchema.parse(request.body);
      const detail = await verificationService.updateOverallVerificationStatus(
        id,
        payload,
      );
      return reply.status(200).send({ ok: true, data: detail });
    },
  );
}

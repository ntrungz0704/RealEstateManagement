import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import { SOURCE_TYPES, type SourceService } from "./source.service.js";

const idParamSchema = z.object({
  id: z.string().uuid("Mã nguồn hàng không hợp lệ."),
});

const createSourceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tên nguồn hàng không được để trống.")
    .max(150, "Tên nguồn hàng tối đa 150 ký tự."),
  sourceType: z.enum(SOURCE_TYPES).optional().default("MANUAL"),
  trustScore: z.coerce
    .number()
    .int("Độ tin cậy phải là số nguyên.")
    .min(1, "Độ tin cậy tối thiểu là 1.")
    .max(5, "Độ tin cậy tối đa là 5.")
    .optional()
    .default(3),
  isActive: z.boolean().optional().default(true),
  notes: z
    .string()
    .max(5000, "Ghi chú tối đa 5000 ký tự.")
    .optional()
    .default(""),
});

const updateSourceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Tên nguồn hàng không được để trống.")
      .max(150, "Tên nguồn hàng tối đa 150 ký tự.")
      .optional(),
    sourceType: z.enum(SOURCE_TYPES).optional(),
    trustScore: z.coerce
      .number()
      .int("Độ tin cậy phải là số nguyên.")
      .min(1, "Độ tin cậy tối thiểu là 1.")
      .max(5, "Độ tin cậy tối đa là 5.")
      .optional(),
    isActive: z.boolean().optional(),
    notes: z.string().max(5000, "Ghi chú tối đa 5000 ký tự.").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Cần ít nhất một trường để cập nhật.",
  });

export function registerSourceRoutes(
  app: FastifyInstance,
  authService: AuthService,
  sourceService: SourceService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get("/api/v1/sources", { preHandler: [requireAuth] }, async () => {
    const items = await sourceService.listSources();
    return {
      data: items,
      meta: { total: items.length },
    };
  });

  app.get(
    "/api/v1/sources/:id",
    { preHandler: [requireAuth] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const source = await sourceService.getSourceById(id);
      return { data: source };
    },
  );

  app.post(
    "/api/v1/sources",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const body = createSourceSchema.parse(request.body);
      const created = await sourceService.createSource(body);
      return reply.status(201).send({ data: created });
    },
  );

  app.patch(
    "/api/v1/sources/:id",
    { preHandler: [requireAuth] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const body = updateSourceSchema.parse(request.body);
      const updated = await sourceService.updateSource(id, body);
      return { data: updated };
    },
  );

  app.delete(
    "/api/v1/sources/:id",
    { preHandler: [requireAuth] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const deleted = await sourceService.softDeleteSource(id);
      return { data: deleted };
    },
  );
}

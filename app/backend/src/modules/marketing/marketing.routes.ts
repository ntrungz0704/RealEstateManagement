import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import type { PropertyImageService } from "../property/propertyImage.service.js";
import { AppError } from "../../core/errors/errorHandler.js";
import {
  MARKETING_AUDIENCES,
  MARKETING_DRAFT_STATUSES,
  MARKETING_PLATFORMS,
  MARKETING_PURPOSES,
  type MarketingService,
} from "./marketing.service.js";

const platformEnum = z.enum(MARKETING_PLATFORMS);
const purposeEnum = z.enum(MARKETING_PURPOSES);
const audienceEnum = z.enum(MARKETING_AUDIENCES);
const statusEnum = z.enum(MARKETING_DRAFT_STATUSES);

const generateBodySchema = z.object({
  platform: platformEnum,
  tiktokDurationSec: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  marketingPurpose: purposeEnum.optional(),
  targetAudience: audienceEnum.optional(),
  customerId: z.string().min(1).optional(),
  customInstructions: z.string().max(500).optional(),
});

const createDraftSchema = z.object({
  platform: platformEnum,
  marketingPurpose: purposeEnum.optional(),
  targetAudience: audienceEnum.optional(),
  customerId: z.string().min(1).nullable().optional(),
  headline: z.string().min(1, "Tiêu đề không được để trống").max(300),
  body: z.string().min(1, "Nội dung không được để trống").max(15000),
  caption: z.string().max(5000).nullable().optional(),
  hashtags: z.string().max(1000).nullable().optional(),
  cta: z.string().max(1000).nullable().optional(),
  originalGeneratedJson: z.string().max(30000).nullable().optional(),
  status: statusEnum.optional(),
});

const updateDraftSchema = z.object({
  headline: z.string().min(1).max(300).optional(),
  body: z.string().min(1).max(15000).optional(),
  caption: z.string().max(5000).nullable().optional(),
  hashtags: z.string().max(1000).nullable().optional(),
  cta: z.string().max(1000).nullable().optional(),
  status: statusEnum.optional(),
});

export function registerMarketingRoutes(
  app: FastifyInstance,
  marketingService: MarketingService,
  authService: AuthService,
  propertyImageService?: PropertyImageService,
): void {
  const authGuard = createRequireAuth(authService);

  app.get(
    "/api/v1/marketing/drafts/summary",
    { preHandler: authGuard },
    async (request) => {
      const q = request.query as { propertyIds?: string };
      const propertyIds = q.propertyIds
        ? q.propertyIds
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
      const summary = await marketingService.getDraftsSummary(propertyIds);
      return { data: summary };
    },
  );

  app.post(
    "/api/v1/marketing/properties/:propertyId/generate",
    { preHandler: authGuard },
    async (request) => {
      const { propertyId } = request.params as { propertyId: string };
      const parsed = generateBodySchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "INVALID_PLATFORM",
          "Nền tảng đăng tin hoặc tham số không hợp lệ.",
        );
      }
      const result = await marketingService.generateForProperty(
        propertyId,
        parsed.data.platform,
        {
          tiktokDurationSec: parsed.data.tiktokDurationSec,
          marketingPurpose: parsed.data.marketingPurpose,
          targetAudience: parsed.data.targetAudience,
          customerId: parsed.data.customerId,
          customInstructions: parsed.data.customInstructions,
        },
      );
      return { data: result };
    },
  );

  app.get(
    "/api/v1/marketing/properties/:propertyId/drafts",
    { preHandler: authGuard },
    async (request) => {
      const { propertyId } = request.params as { propertyId: string };
      const q = request.query as { platform?: string };
      let platform: (typeof MARKETING_PLATFORMS)[number] | undefined;
      if (q.platform) {
        const parsed = platformEnum.safeParse(q.platform);
        if (!parsed.success) {
          throw new AppError(
            400,
            "INVALID_PLATFORM",
            "Nền tảng lọc không hợp lệ.",
          );
        }
        platform = parsed.data;
      }
      const drafts = await marketingService.listDraftsByProperty(
        propertyId,
        platform,
      );
      return { data: { items: drafts } };
    },
  );

  app.post(
    "/api/v1/marketing/properties/:propertyId/drafts",
    { preHandler: authGuard },
    async (request, reply) => {
      const { propertyId } = request.params as { propertyId: string };
      const parsed = createDraftSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Dữ liệu bản nháp không hợp lệ.",
        );
      }
      const result = await marketingService.createDraft(propertyId, parsed.data);
      return reply.status(201).send({ data: result });
    },
  );

  app.patch(
    "/api/v1/marketing/drafts/:draftId",
    { preHandler: authGuard },
    async (request) => {
      const { draftId } = request.params as { draftId: string };
      const parsed = updateDraftSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ.",
        );
      }
      const result = await marketingService.updateDraft(draftId, parsed.data);
      return { data: result };
    },
  );

  app.delete(
    "/api/v1/marketing/drafts/:draftId",
    { preHandler: authGuard },
    async (request) => {
      const { draftId } = request.params as { draftId: string };
      await marketingService.deleteDraft(draftId);
      return { data: { deleted: true } };
    },
  );

  // WP-IMAGE-01G: Return ONLY images authorized for commercial marketing reuse
  app.get(
    "/api/v1/marketing/properties/:propertyId/eligible-images",
    { preHandler: authGuard },
    async (request) => {
      if (!propertyImageService) {
        throw new AppError(
          503,
          "IMAGE_SERVICE_UNAVAILABLE",
          "Dịch vụ hình ảnh chưa sẵn sàng.",
        );
      }
      const { propertyId } = request.params as { propertyId: string };
      const all = await propertyImageService.listPropertyImages(propertyId);
      const eligible = all.filter((img) => img.canUseForMarketing);
      return {
        data: {
          items: eligible,
          eligibleCount: eligible.length,
          ineligibleCount: all.length - eligible.length,
        },
      };
    },
  );

  // WP-IMAGE-01G: Server-side guard rejecting any unapproved image selection (403)
  app.post(
    "/api/v1/marketing/properties/:propertyId/validate-images",
    { preHandler: authGuard },
    async (request, reply) => {
      if (!propertyImageService) {
        throw new AppError(
          503,
          "IMAGE_SERVICE_UNAVAILABLE",
          "Dịch vụ hình ảnh chưa sẵn sàng.",
        );
      }
      const { propertyId } = request.params as { propertyId: string };
      const body = z
        .object({
          imageIds: z.array(z.string().min(1)).max(20),
        })
        .parse(request.body ?? {});

      const all = await propertyImageService.listPropertyImages(propertyId);
      const eligibleSet = new Set(
        all.filter((img) => img.canUseForMarketing).map((img) => img.id),
      );
      const unauthorizedIds = body.imageIds.filter((id) => !eligibleSet.has(id));
      if (unauthorizedIds.length > 0) {
        return reply.status(403).send({
          ok: false,
          error: {
            code: "MARKETING_IMAGE_NOT_AUTHORIZED",
            message:
              "Một hoặc nhiều hình ảnh chưa được cấp quyền sử dụng thương mại cho Marketing.",
            unauthorizedIds,
          },
        });
      }
      return reply.status(200).send({
        ok: true,
        data: { authorized: true, count: body.imageIds.length },
      });
    },
  );
}

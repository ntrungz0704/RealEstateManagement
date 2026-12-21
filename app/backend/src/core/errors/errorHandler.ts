import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AuthError } from "../../modules/auth/auth.service.js";
import { MediaSecurityError } from "../../modules/property/mediaStorage.js";
import { PropertyError } from "../../modules/property/property.service.js";
import { VerificationError } from "../../modules/property/verification.service.js";
import { SourceError } from "../../modules/source/source.service.js";
import { DealError } from "../../modules/deal/deal.service.js";
import { ViewingError } from "../../modules/viewing/viewing.service.js";
import { FinanceError } from "../../modules/finance/finance.service.js";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function registerErrorHandler(
  error:
    | FastifyError
    | ZodError
    | AuthError
    | SourceError
    | PropertyError
    | MediaSecurityError
    | VerificationError
    | DealError
    | ViewingError
    | FinanceError
    | AppError,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof ZodError) {
    void reply.status(400).send({
      error: {
        code: "VALIDATION_ERROR",
        message: "Dữ liệu đầu vào không hợp lệ.",
        details: error.flatten().fieldErrors,
      },
    });
    return;
  }

  if (
    error instanceof AuthError ||
    error instanceof SourceError ||
    error instanceof PropertyError ||
    error instanceof MediaSecurityError ||
    error instanceof VerificationError ||
    error instanceof DealError ||
    error instanceof ViewingError ||
    error instanceof FinanceError ||
    error instanceof AppError
  ) {
    void reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
      },
    });
    return;
  }

  const statusCode =
    error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
  void reply.status(statusCode).send({
    error: {
      code:
        error.code ??
        (statusCode === 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR"),
      message:
        statusCode === 500
          ? "Đã xảy ra lỗi hệ thống cục bộ. Vui lòng thử lại."
          : error.message,
    },
  });
}

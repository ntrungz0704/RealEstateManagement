import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AuthService } from "../auth/auth.service.js";
import { createRequireAuth } from "../auth/auth.routes.js";
import {
  ImportParseError,
  MAX_IMPORT_FILE_SIZE_BYTES,
  parseImportFile,
} from "./import.parser.js";
import {
  generateErrorReportCsv,
  type ImportService,
} from "./import.service.js";
import {
  ImportHttpError,
  type ImportTargetField,
  type ParsedFileResult,
} from "./import.types.js";
import { analyzeWorkbook } from "./workbook.analyzer.js";

interface StagedImportUpload {
  parsed: ParsedFileResult;
  createdAt: number;
  executed: boolean;
}

const UPLOAD_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_STAGED_UPLOADS = 20;

const mappingsSchema = z.record(z.string(), z.string());

const previewBodySchema = z.object({
  uploadId: z.string().uuid(),
  mappings: mappingsSchema,
  defaultPropertyTypeCode: z.string().optional(),
});

const executeBodySchema = z.object({
  uploadId: z.string().uuid(),
  sourceId: z.string().uuid(),
  mappings: mappingsSchema,
  defaultPropertyTypeCode: z.string().optional(),
});

const errorReportBodySchema = z.object({
  errors: z.array(
    z.object({
      rowNumber: z.number().int().positive(),
      sourceColumn: z.string(),
      targetField: z.string(),
      originalValue: z.string(),
      message: z.string(),
    }),
  ),
});

export function registerImportRoutes(
  app: FastifyInstance,
  authService: AuthService,
  importService: ImportService,
): void {
  const requireAuth = createRequireAuth(authService);
  const stagedUploads = new Map<string, StagedImportUpload>();

  const cleanupExpired = () => {
    const now = Date.now();
    for (const [id, entry] of stagedUploads.entries()) {
      if (now - entry.createdAt > UPLOAD_TTL_MS) {
        stagedUploads.delete(id);
      }
    }
    if (stagedUploads.size >= MAX_STAGED_UPLOADS) {
      const oldestKey = stagedUploads.keys().next().value;
      if (oldestKey) stagedUploads.delete(oldestKey);
    }
  };

  // WP-EXCEL-02A: Read-only Workbook Structure Analyzer (.xlsx / .csv)
  app.post(
    "/api/v1/import/analyze",
    { preHandler: requireAuth },
    async (request, reply) => {
      const file = await request.file();
      if (!file) {
        return reply.status(400).send({
          error: { code: "IMPORT_MISSING_FILE", message: "Vui lòng chọn tệp để phân tích." },
        });
      }
      const buffer = await file.toBuffer();
      try {
        const profile = await analyzeWorkbook(file.filename, buffer);
        return reply.status(200).send({ data: profile });
      } catch (err) {
        if (err instanceof ImportParseError) {
          return reply.status(400).send({
            error: { code: err.code, message: err.message },
          });
        }
        throw err;
      }
    },
  );

  app.post(
    "/api/v1/import/parse",
    { preHandler: requireAuth },
    async (request, reply) => {
      const file = await request.file({
        limits: { fileSize: MAX_IMPORT_FILE_SIZE_BYTES + 1024 },
      });
      if (!file) {
        throw new ImportHttpError(
          400,
          "IMPORT_FILE_REQUIRED",
          "Vui lòng chọn tệp Excel (.xlsx) hoặc CSV (.csv).",
        );
      }

      const buffer = await file.toBuffer();
      let parsed: ParsedFileResult;
      try {
        parsed = await parseImportFile(file.filename, buffer);
      } catch (err) {
        if (err instanceof ImportParseError) {
          throw new ImportHttpError(400, err.code, err.message);
        }
        throw err;
      }

      cleanupExpired();
      const uploadId = crypto.randomUUID();
      stagedUploads.set(uploadId, {
        parsed,
        createdAt: Date.now(),
        executed: false,
      });

      return reply.status(200).send({
        ok: true,
        data: {
          uploadId,
          fileName: parsed.fileName,
          fileType: parsed.fileType,
          headers: parsed.headers,
          totalRows: parsed.rows.length,
          suggestedMappings: parsed.suggestedMappings,
        },
      });
    },
  );

  app.post(
    "/api/v1/import/preview",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = previewBodySchema.parse(request.body);
      const staged = stagedUploads.get(body.uploadId);
      if (!staged) {
        throw new ImportHttpError(
          404,
          "IMPORT_UPLOAD_NOT_FOUND",
          "Phiên tải tệp không tồn tại hoặc đã hết hạn. Vui lòng tải lại tệp.",
        );
      }

      const preview = importService.previewImport(
        staged.parsed,
        body.mappings as Record<string, ImportTargetField | "">,
        body.defaultPropertyTypeCode,
      );

      return reply.status(200).send({
        ok: true,
        data: preview,
      });
    },
  );

  app.post(
    "/api/v1/import/execute",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = executeBodySchema.parse(request.body);
      const staged = stagedUploads.get(body.uploadId);
      if (!staged) {
        throw new ImportHttpError(
          404,
          "IMPORT_UPLOAD_NOT_FOUND",
          "Phiên tải tệp không tồn tại hoặc đã hết hạn. Vui lòng tải lại tệp.",
        );
      }
      if (staged.executed) {
        throw new ImportHttpError(
          409,
          "IMPORT_ALREADY_EXECUTED",
          "Tệp này đã được thực thi import trước đó. Vui lòng tải lại tệp nếu muốn import lần nữa.",
        );
      }

      staged.executed = true;
      try {
        const summary = await importService.executeImport(
          staged.parsed,
          body.sourceId,
          body.mappings as Record<string, ImportTargetField | "">,
          body.defaultPropertyTypeCode,
        );
        stagedUploads.delete(body.uploadId);
        return reply.status(200).send({
          ok: true,
          data: summary,
        });
      } catch (err) {
        staged.executed = false;
        throw err;
      }
    },
  );

  app.post(
    "/api/v1/import/error-report",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = errorReportBodySchema.parse(request.body);
      const csv = generateErrorReportCsv(body.errors);
      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          'attachment; filename="import-error-report.csv"',
        )
        .status(200)
        .send(csv);
    },
  );
}

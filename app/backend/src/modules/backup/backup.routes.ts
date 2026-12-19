import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Client } from "@libsql/client";
import { createRequireAuth } from "../auth/auth.routes.js";
import type { AuthService } from "../auth/auth.service.js";
import { BackupService, BackupServiceError } from "./backup.service.js";
import { RestoreService, RestoreServiceError } from "./restore.service.js";

const execFileAsync = promisify(execFile);

export interface BackupSummaryDto {
  id: string;
  createdAt: string;
  schemaVersion: string;
  generationId: string;
  kind: "MANUAL" | "SAFETY";
  validationStatus: "VALID" | "INVALID" | "INCOMPATIBLE" | "MISSING";
  sizeBytes: number;
}

export interface BackupRoutesOptions {
  client: Client;
  trustedDataDir: string;
  databasePath: string;
  mediaStorageDir: string;
  schemaVersion: string;
  onRestorePrepared?: () => void;
  getRecoveryStatus?: () => {
    status: "IDLE" | "RESTART_REQUIRED" | "FAILED";
    message?: string;
  };
}

function isSafeBackupId(id: string): boolean {
  return (
    id.length > 0 &&
    id.length <= 120 &&
    !id.includes("/") &&
    !id.includes("\\") &&
    !id.includes("..") &&
    /^[a-zA-Z0-9._-]+$/.test(id)
  );
}

async function getDirSizeBytes(dirPath: string): Promise<number> {
  let total = 0;
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += await getDirSizeBytes(full);
    } else if (entry.isFile()) {
      const stat = await fs.stat(full);
      total += stat.size;
    }
  }
  return total;
}

async function inspectBackupDir(
  backupDir: string,
  id: string,
  expectedSchemaVersion: string,
): Promise<BackupSummaryDto> {
  try {
    const manifestPath = path.join(backupDir, "manifest.json");
    const rawManifest = await fs.readFile(manifestPath, "utf8");
    const manifest = JSON.parse(rawManifest) as {
      createdAt?: string;
      schemaVersion?: string;
      generationId?: string;
    };
    if (
      !manifest.createdAt ||
      !manifest.schemaVersion ||
      !manifest.generationId
    ) {
      throw new Error("Missing required manifest fields");
    }
    const sizeBytes = await getDirSizeBytes(backupDir);
    const compatible = manifest.schemaVersion === expectedSchemaVersion;
    return {
      id,
      createdAt: manifest.createdAt,
      schemaVersion: manifest.schemaVersion,
      generationId: manifest.generationId,
      kind: id.startsWith("safety-") ? "SAFETY" : "MANUAL",
      validationStatus: compatible ? "VALID" : "INCOMPATIBLE",
      sizeBytes,
    };
  } catch {
    return {
      id,
      createdAt: new Date(0).toISOString(),
      schemaVersion: "unknown",
      generationId: "unknown",
      kind: id.startsWith("safety-") ? "SAFETY" : "MANUAL",
      validationStatus: "INVALID",
      sizeBytes: 0,
    };
  }
}

function handleBackupError(err: unknown, reply: FastifyReply) {
  if (err instanceof BackupServiceError || err instanceof RestoreServiceError) {
    return reply.status(err.statusCode).send({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }
  throw err;
}

export function registerBackupRoutes(
  app: FastifyInstance,
  authService: AuthService,
  options: BackupRoutesOptions,
): void {
  const requireAuth = createRequireAuth(authService);
  const resolvedDataDir = path.resolve(options.trustedDataDir);
  const backupsRoot = path.join(
    path.dirname(resolvedDataDir),
    `${path.basename(resolvedDataDir)}-backups`,
  );

  app.get(
    "/api/v1/backups/recovery-status",
    { preHandler: [requireAuth] },
    async () => {
      return (
        options.getRecoveryStatus?.() ?? {
          status: "IDLE",
        }
      );
    },
  );

  app.get(
    "/api/v1/backups",
    { preHandler: [requireAuth] },
    async () => {
      await fs.mkdir(backupsRoot, { recursive: true });
      const entries = await fs.readdir(backupsRoot, { withFileTypes: true });
      const items: BackupSummaryDto[] = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const summary = await inspectBackupDir(
          path.join(backupsRoot, entry.name),
          entry.name,
          options.schemaVersion,
        );
        items.push(summary);
      }
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { items };
    },
  );

  app.post(
    "/api/v1/backups",
    { preHandler: [requireAuth] },
    async (_request, reply) => {
      await fs.mkdir(backupsRoot, { recursive: true });
      await fs.mkdir(options.mediaStorageDir, { recursive: true });
      const id = `backup-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
      const destinationDir = path.join(backupsRoot, id);
      try {
        const backupService = new BackupService();
        await backupService.createBackup({
          client: options.client,
          trustedDataDir: options.trustedDataDir,
          databasePath: options.databasePath,
          mediaStorageDir: options.mediaStorageDir,
          destinationDir,
          schemaVersion: options.schemaVersion,
        });
        const backup = await inspectBackupDir(
          destinationDir,
          id,
          options.schemaVersion,
        );
        return reply.status(201).send({ backup });
      } catch (err) {
        return handleBackupError(err, reply);
      }
    },
  );

  app.post(
    "/api/v1/backups/:id/restore",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isSafeBackupId(id)) {
        return reply.status(400).send({
          error: {
            code: "BACKUP_INVALID_ID",
            message: "Mã bản sao lưu không hợp lệ.",
          },
        });
      }
      const backupDir = path.join(backupsRoot, id);
      try {
        await fs.access(backupDir);
      } catch {
        return reply.status(404).send({
          error: {
            code: "BACKUP_NOT_FOUND",
            message: "Không tìm thấy bản sao lưu.",
          },
        });
      }

      try {
        const restoreService = new RestoreService();
        await restoreService.prepareRestore({
          client: options.client,
          backupDir,
          trustedDataDir: options.trustedDataDir,
          databasePath: options.databasePath,
          mediaStorageDir: options.mediaStorageDir,
          expectedSchemaVersion: options.schemaVersion,
        });
        options.onRestorePrepared?.();
        return reply.status(200).send({
          prepared: true,
          restartRequired: true,
          message:
            "Đã chuẩn bị khôi phục dữ liệu. Vui lòng khởi động lại ứng dụng để hoàn tất.",
        });
      } catch (err) {
        return handleBackupError(err, reply);
      }
    },
  );

  app.get(
    "/api/v1/backups/:id/export",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isSafeBackupId(id)) {
        return reply.status(400).send({
          error: {
            code: "BACKUP_INVALID_ID",
            message: "Mã bản sao lưu không hợp lệ.",
          },
        });
      }
      const backupDir = path.join(backupsRoot, id);
      try {
        await fs.access(backupDir);
      } catch {
        return reply.status(404).send({
          error: {
            code: "BACKUP_NOT_FOUND",
            message: "Không tìm thấy bản sao lưu.",
          },
        });
      }

      const tempZip = path.join(
        options.trustedDataDir,
        `export-${randomUUID()}.zip`,
      );
      try {
        await execFileAsync("tar", ["-a", "-c", "-f", tempZip, "-C", backupDir, "."]);
        const buffer = await fs.readFile(tempZip);
        reply.header("Content-Type", "application/zip");
        reply.header(
          "Content-Disposition",
          `attachment; filename="${id}.zip"`,
        );
        return reply.send(buffer);
      } catch {
        return reply.status(500).send({
          error: {
            code: "EXPORT_FAILED",
            message: "Không thể đóng gói bản sao lưu.",
          },
        });
      } finally {
        await fs.rm(tempZip, { force: true }).catch(() => {});
      }
    },
  );

  app.post(
    "/api/v1/backups/import",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const file = await request.file();
      if (!file) {
        return reply.status(400).send({
          error: {
            code: "IMPORT_INVALID_ARCHIVE",
            message: "Vui lòng chọn tệp ZIP sao lưu.",
          },
        });
      }

      await fs.mkdir(backupsRoot, { recursive: true });
      const tempDir = path.join(
        options.trustedDataDir,
        `import-tmp-${randomUUID()}`,
      );
      const tempZip = path.join(tempDir, "upload.zip");
      const extractDir = path.join(tempDir, "extracted");

      try {
        await fs.mkdir(extractDir, { recursive: true });
        const buf = await file.toBuffer();
        await fs.writeFile(tempZip, buf);

        const listRes = await execFileAsync("tar", ["-t", "-f", tempZip]);
        const entries = listRes.stdout
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (entries.length === 0 || entries.length > 500) {
          return reply.status(400).send({
            error: {
              code: "IMPORT_INVALID_ARCHIVE",
              message: "Tệp ZIP không hợp lệ hoặc vượt quá giới hạn tệp.",
            },
          });
        }
        for (const entry of entries) {
          if (
            entry.startsWith("/") ||
            entry.startsWith("\\") ||
            entry.includes("..") ||
            /^[a-zA-Z]:/.test(entry)
          ) {
            return reply.status(400).send({
              error: {
                code: "IMPORT_INVALID_ARCHIVE",
                message: "Tệp ZIP chứa đường dẫn không an toàn.",
              },
            });
          }
        }

        await execFileAsync("tar", ["-x", "-f", tempZip, "-C", extractDir]);
        const rawImportManifest = await fs.readFile(
          path.join(extractDir, "manifest.json"),
          "utf8",
        );
        const manifest = JSON.parse(rawImportManifest) as {
          schemaVersion?: string;
          generationId?: string;
          createdAt?: string;
        };
        if (
          !manifest.schemaVersion ||
          !manifest.generationId ||
          !manifest.createdAt
        ) {
          throw new Error("Invalid manifest");
        }
        if (manifest.schemaVersion !== options.schemaVersion) {
          return reply.status(400).send({
            error: {
              code: "BACKUP_INCOMPATIBLE",
              message: "Phiên bản sao lưu không tương thích.",
            },
          });
        }

        const newId = `import-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
        const targetDir = path.join(backupsRoot, newId);
        await fs.rename(extractDir, targetDir);
        const backup = await inspectBackupDir(
          targetDir,
          newId,
          options.schemaVersion,
        );
        return reply.status(201).send({ backup });
      } catch {
        return reply.status(400).send({
          error: {
            code: "IMPORT_INVALID_ARCHIVE",
            message: "Tệp ZIP sao lưu không hợp lệ hoặc bị hỏng.",
          },
        });
      } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    },
  );
}
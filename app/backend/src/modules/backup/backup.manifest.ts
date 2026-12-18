import crypto from "node:crypto";
import { z } from "zod";

export const BACKUP_FORMAT_VERSION = 1 as const;
export const GENERATION_ID_REGEX = /^gen_[0-9a-f]{32}$/;
export const SHA256_REGEX = /^[0-9a-f]{64}$/;

export class BackupManifestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BackupManifestError";
  }
}

export function createGenerationId(): string {
  return `gen_${crypto.randomBytes(16).toString("hex")}`;
}

export function isValidGenerationId(id: unknown): id is string {
  return typeof id === "string" && GENERATION_ID_REGEX.test(id);
}

export function normalizeManifestRelativePath(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new BackupManifestError(
      "INVALID_PATH",
      "Đường dẫn tệp trong manifest phải là chuỗi.",
    );
  }
  if (raw.trim().length === 0) {
    throw new BackupManifestError(
      "EMPTY_PATH",
      "Đường dẫn tệp trong manifest không được rỗng.",
    );
  }
  const trimmed = raw;
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    /^[a-zA-Z]:/.test(trimmed) ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("\\\\")
  ) {
    throw new BackupManifestError(
      "ABSOLUTE_PATH_NOT_ALLOWED",
      `Đường dẫn tuyệt đối không được phép: ${trimmed}`,
    );
  }
  if (trimmed.includes("\\")) {
    throw new BackupManifestError(
      "INVALID_SEPARATOR",
      `Đường dẫn phải dùng dấu '/': ${trimmed}`,
    );
  }
  const segments = trimmed.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      throw new BackupManifestError(
        "PATH_TRAVERSAL_NOT_ALLOWED",
        `Đường dẫn không hợp lệ: ${trimmed}`,
      );
    }
  }
  return segments.join("/");
}

const manifestFileEntrySchema = z
  .object({
    relativePath: z.string().min(1),
    sizeBytes: z.number().int().nonnegative(),
    sha256: z
      .string()
      .regex(SHA256_REGEX, "SHA-256 phải gồm đúng 64 ký tự hex chữ thường."),
  })
  .strict();

export const backupManifestSchema = z
  .object({
    backupFormatVersion: z.literal(BACKUP_FORMAT_VERSION),
    appVersion: z.string().min(1),
    schemaVersion: z.string().min(1),
    generationId: z
      .string()
      .regex(
        GENERATION_ID_REGEX,
        "generationId không đúng định dạng gen_<32-hex>.",
      ),
    createdAt: z.string().datetime(),
    files: z.array(manifestFileEntrySchema),
  })
  .strict();

export type BackupManifestFileEntry = z.infer<typeof manifestFileEntrySchema>;
export type BackupManifest = z.infer<typeof backupManifestSchema>;

export function parseBackupManifest(input: unknown): BackupManifest {
  const parsed = backupManifestSchema.safeParse(input);
  if (!parsed.success) {
    throw new BackupManifestError(
      "INVALID_MANIFEST_SCHEMA",
      `Manifest sao lưu không hợp lệ: ${parsed.error.issues[0]?.message ?? "lỗi cấu trúc"}`,
    );
  }

  const seenPaths = new Set<string>();
  const normalizedFiles: BackupManifestFileEntry[] = [];
  for (const entry of parsed.data.files) {
    const normPath = normalizeManifestRelativePath(entry.relativePath);
    if (seenPaths.has(normPath)) {
      throw new BackupManifestError(
        "DUPLICATE_MANIFEST_PATH",
        `Đường dẫn bị trùng lặp trong manifest: ${normPath}`,
      );
    }
    seenPaths.add(normPath);
    normalizedFiles.push({
      relativePath: normPath,
      sizeBytes: entry.sizeBytes,
      sha256: entry.sha256,
    });
  }

  return {
    ...parsed.data,
    files: normalizedFiles,
  };
}

export function verifyManifestGenerationMatch(
  dbManifest: BackupManifest,
  mediaManifest: BackupManifest,
): void {
  if (dbManifest.generationId !== mediaManifest.generationId) {
    throw new BackupManifestError(
      "GENERATION_MISMATCH",
      "Generation ID của cơ sở dữ liệu và thư mục media không khớp.",
    );
  }
  if (dbManifest.schemaVersion !== mediaManifest.schemaVersion) {
    throw new BackupManifestError(
      "SCHEMA_VERSION_MISMATCH",
      "Schema version của cơ sở dữ liệu và thư mục media không khớp.",
    );
  }
}

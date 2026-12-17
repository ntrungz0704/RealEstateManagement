import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { normalizeRelativePath } from "../../core/utils/pathSafety.js";

export interface DetectedFileType {
  mediaType: "IMAGE" | "DOCUMENT";
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  extension: ".jpg" | ".png" | ".webp" | ".pdf";
}

export class MediaSecurityError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "MediaSecurityError";
  }
}

/**
 * Inspects file magic bytes and validates against the file extension.
 * Never trusts browser-supplied MIME types.
 */
export function validateFileContentAndExtension(
  buffer: Buffer,
  originalFilename: string,
): DetectedFileType {
  const ext = path.extname(originalFilename).toLowerCase();
  if (!ext) {
    throw new MediaSecurityError(
      "INVALID_FILE_TYPE",
      400,
      "Tệp tải lên phải có phần mở rộng hợp lệ (.jpg, .jpeg, .png, .webp, .pdf).",
    );
  }

  let detected: DetectedFileType | null = null;

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    detected = {
      mediaType: "IMAGE",
      mimeType: "image/jpeg",
      extension: ".jpg",
    };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detected = {
      mediaType: "IMAGE",
      mimeType: "image/png",
      extension: ".png",
    };
  }
  // WEBP: RIFF....WEBP
  else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    detected = {
      mediaType: "IMAGE",
      mimeType: "image/webp",
      extension: ".webp",
    };
  }
  // PDF: %PDF-
  else if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    detected = {
      mediaType: "DOCUMENT",
      mimeType: "application/pdf",
      extension: ".pdf",
    };
  }

  if (!detected) {
    throw new MediaSecurityError(
      "UNSUPPORTED_FILE_CONTENT",
      400,
      "Nội dung tệp không hợp lệ. Chỉ hỗ trợ ảnh (JPEG, PNG, WEBP) và tài liệu PDF.",
    );
  }

  const allowedExtsForDetected: Record<DetectedFileType["mimeType"], string[]> =
    {
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"],
      "image/webp": [".webp"],
      "application/pdf": [".pdf"],
    };

  if (!allowedExtsForDetected[detected.mimeType].includes(ext)) {
    throw new MediaSecurityError(
      "FILE_EXTENSION_MISMATCH",
      400,
      "Phần mở rộng của tệp không khớp với nội dung thực tế.",
    );
  }

  return detected;
}

function isContainedInCanonicalBase(
  canonicalBase: string,
  canonicalTarget: string,
): boolean {
  if (canonicalTarget === canonicalBase) {
    return true;
  }
  const baseWithSep = canonicalBase.endsWith(path.sep)
    ? canonicalBase
    : `${canonicalBase}${path.sep}`;
  if (process.platform === "win32") {
    return canonicalTarget.toLowerCase().startsWith(baseWithSep.toLowerCase());
  }
  return canonicalTarget.startsWith(baseWithSep);
}

/**
 * Resolves and verifies that every existing path segment under `storageRoot`
 * is a real directory/file (not a symlink) and remains strictly inside `canonicalBase`.
 *
 * Note on TOCTOU: Checking `lstatSync` + `realpathSync` immediately before I/O
 * eliminates symlink-escape attacks in normal operation; residual OS-level race
 * conditions between check and open are mitigated by exclusive temp-file creation.
 */
export function resolveContainedMediaPath(
  storageRoot: string,
  relativePath: string,
): { canonicalBase: string; targetPath: string; safeRelativePath: string } {
  const safeRel = normalizeRelativePath(relativePath);
  fs.mkdirSync(storageRoot, { recursive: true });
  const canonicalBase = fs.realpathSync(storageRoot);

  const segments = safeRel.split("/").filter(Boolean);
  let current = canonicalBase;

  for (const seg of segments) {
    current = path.join(current, seg);
    if (fs.existsSync(current)) {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) {
        throw new MediaSecurityError(
          "SYMLINK_NOT_ALLOWED",
          403,
          "Phát hiện liên kết biểu tượng (symlink) không hợp lệ trong thư mục lưu trữ.",
        );
      }
      const realCurrent = fs.realpathSync(current);
      if (!isContainedInCanonicalBase(canonicalBase, realCurrent)) {
        throw new MediaSecurityError(
          "PATH_ESCAPE_DETECTED",
          403,
          "Đường dẫn đích vượt ra ngoài thư mục lưu trữ cho phép.",
        );
      }
    }
  }

  return {
    canonicalBase,
    targetPath: current,
    safeRelativePath: safeRel,
  };
}

export function writeMediaFileSafely(
  storageRoot: string,
  relativePath: string,
  buffer: Buffer,
): { checksumSha256: string; safeRelativePath: string } {
  const { canonicalBase, targetPath, safeRelativePath } =
    resolveContainedMediaPath(storageRoot, relativePath);

  const parentDir = path.dirname(targetPath);
  fs.mkdirSync(parentDir, { recursive: true });

  // Re-verify parent directory canonical path after mkdirSync
  const realParent = fs.realpathSync(parentDir);
  if (!isContainedInCanonicalBase(canonicalBase, realParent)) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Thư mục đích nằm ngoài phạm vi lưu trữ cho phép.",
    );
  }

  if (fs.existsSync(targetPath)) {
    throw new MediaSecurityError(
      "FILE_ALREADY_EXISTS",
      409,
      "Tệp lưu trữ đã tồn tại.",
    );
  }

  const tmpPath = path.join(
    realParent,
    `.tmp-${crypto.randomUUID()}-${path.basename(targetPath)}`,
  );

  try {
    const fd = fs.openSync(tmpPath, "wx");
    try {
      fs.writeFileSync(fd, buffer);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }

  const checksumSha256 = crypto
    .createHash("sha256")
    .update(buffer)
    .digest("hex");

  return { checksumSha256, safeRelativePath };
}

export function readContainedMediaFile(
  storageRoot: string,
  relativePath: string,
): Buffer {
  const { targetPath } = resolveContainedMediaPath(storageRoot, relativePath);
  if (!fs.existsSync(targetPath)) {
    throw new MediaSecurityError(
      "MEDIA_FILE_NOT_FOUND",
      404,
      "Không tìm thấy tệp phương tiện trên hệ thống.",
    );
  }
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new MediaSecurityError(
      "INVALID_MEDIA_FILE",
      403,
      "Tệp phương tiện không hợp lệ.",
    );
  }
  return fs.readFileSync(targetPath);
}

export function deleteContainedMediaFile(
  storageRoot: string,
  relativePath: string,
): void {
  const { targetPath } = resolveContainedMediaPath(storageRoot, relativePath);
  if (fs.existsSync(targetPath)) {
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) {
      throw new MediaSecurityError(
        "SYMLINK_NOT_ALLOWED",
        403,
        "Không được phép xóa liên kết biểu tượng.",
      );
    }
    fs.unlinkSync(targetPath);
  }
}

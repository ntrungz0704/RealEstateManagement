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
  } else if (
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
  } else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    detected = {
      mediaType: "IMAGE",
      mimeType: "image/webp",
      extension: ".webp",
    };
  } else if (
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

function lstatOrNull(targetPath: string): fs.Stats | null {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

function verifyDirectoryComponentsNoSymlinks(targetDir: string): string {
  const resolved = path.resolve(targetDir);
  const parsed = path.parse(resolved);
  const rel = resolved.slice(parsed.root.length);
  const segments = rel.split(path.sep).filter(Boolean);

  let current = parsed.root;
  for (const seg of segments) {
    current = path.join(current, seg);
    const stat = lstatOrNull(current);
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new MediaSecurityError(
          "SYMLINK_NOT_ALLOWED",
          403,
          `Phát hiện symlink trong đường dẫn thư mục: ${seg}`,
        );
      }
      if (!stat.isDirectory()) {
        throw new MediaSecurityError(
          "INVALID_STORAGE_ROOT",
          500,
          `Thành phần đường dẫn không phải thư mục hợp lệ: ${seg}`,
        );
      }
    }
  }

  fs.mkdirSync(resolved, { recursive: true });
  return fs.realpathSync(resolved);
}

/**
 * Verifies every existing path component from filesystem root to `trustedDataDir`
 * and `storageRoot`, rejecting any symlinked component, and enforces that
 * `storageRoot` is strictly contained within `canonicalDataDir`.
 */
export function ensureVerifiedStorageRoot(
  storageRoot: string,
  trustedDataDir?: string,
): string {
  const canonicalDataDir =
    trustedDataDir !== undefined
      ? verifyDirectoryComponentsNoSymlinks(trustedDataDir)
      : null;

  const canonicalRoot = verifyDirectoryComponentsNoSymlinks(storageRoot);
  if (
    canonicalDataDir !== null &&
    !isContainedInCanonicalBase(canonicalDataDir, canonicalRoot)
  ) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Thư mục lưu trữ media nằm ngoài thư mục dữ liệu đáng tin cậy.",
    );
  }

  return canonicalRoot;
}

/**
 * Resolves and verifies that every existing path segment under `storageRoot`
 * is a real directory/file (not a symlink, including dangling symlinks) and
 * remains strictly inside `canonicalBase` (and `trustedDataDir` if provided).
 */
export function resolveContainedMediaPath(
  storageRoot: string,
  relativePath: string,
  trustedDataDir?: string,
): { canonicalBase: string; targetPath: string; safeRelativePath: string } {
  const safeRel = normalizeRelativePath(relativePath);
  const canonicalBase = ensureVerifiedStorageRoot(storageRoot, trustedDataDir);

  const segments = safeRel.split("/").filter(Boolean);
  let current = canonicalBase;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    current = path.join(current, seg);
    const stat = lstatOrNull(current);
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new MediaSecurityError(
          "SYMLINK_NOT_ALLOWED",
          403,
          "Phát hiện liên kết biểu tượng (symlink) không hợp lệ trong thư mục lưu trữ.",
        );
      }
      const isLastSegment = i === segments.length - 1;
      if (!isLastSegment && !stat.isDirectory()) {
        throw new MediaSecurityError(
          "INVALID_MEDIA_PATH",
          400,
          "Đường dẫn thư mục cha không hợp lệ.",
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
  trustedDataDir?: string,
): { checksumSha256: string; safeRelativePath: string } {
  const { canonicalBase, targetPath, safeRelativePath } =
    resolveContainedMediaPath(storageRoot, relativePath, trustedDataDir);

  const parentDir = path.dirname(targetPath);
  fs.mkdirSync(parentDir, { recursive: true });

  const parentStat = lstatOrNull(parentDir);
  if (!parentStat || parentStat.isSymbolicLink() || !parentStat.isDirectory()) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Thư mục đích không hợp lệ hoặc là symlink.",
    );
  }

  const realParent = fs.realpathSync(parentDir);
  if (!isContainedInCanonicalBase(canonicalBase, realParent)) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Thư mục đích nằm ngoài phạm vi lưu trữ cho phép.",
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

    // Atomic no-overwrite linkSync: fails with EEXIST if targetPath already exists
    try {
      fs.linkSync(tmpPath, targetPath);
    } catch (linkErr) {
      if ((linkErr as NodeJS.ErrnoException).code === "EEXIST") {
        throw new MediaSecurityError(
          "FILE_ALREADY_EXISTS",
          409,
          "Tệp lưu trữ đã tồn tại.",
        );
      }
      throw linkErr;
    }
  } finally {
    try {
      if (lstatOrNull(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore temp cleanup error
    }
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
  trustedDataDir?: string,
): Buffer {
  const { targetPath } = resolveContainedMediaPath(
    storageRoot,
    relativePath,
    trustedDataDir,
  );
  const stat = lstatOrNull(targetPath);
  if (!stat) {
    throw new MediaSecurityError(
      "MEDIA_FILE_NOT_FOUND",
      404,
      "Không tìm thấy tệp phương tiện trên hệ thống.",
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new MediaSecurityError(
      "SYMLINK_NOT_ALLOWED",
      403,
      "Tệp phương tiện không hợp lệ hoặc là symlink.",
    );
  }

  // Use O_NOFOLLOW on platforms that support it (Linux/macOS) to prevent
  // symlink substitution between lstatSync() and openSync().
  const noFollowFlag =
    (fs.constants as { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0;
  const openFlags = fs.constants.O_RDONLY | noFollowFlag;

  let fd: number;
  try {
    fd = fs.openSync(targetPath, openFlags);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ELOOP") {
      throw new MediaSecurityError(
        "SYMLINK_NOT_ALLOWED",
        403,
        "Phát hiện symlink khi mở tệp (O_NOFOLLOW).",
      );
    }
    throw err;
  }

  try {
    const fstat = fs.fstatSync(fd);
    if (!fstat.isFile()) {
      throw new MediaSecurityError(
        "INVALID_MEDIA_FILE",
        403,
        "Tệp phương tiện không phải tệp thông thường.",
      );
    }
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function computeDeterministicStagedPath(
  storageRoot: string,
  taskId: string,
  trustedDataDir?: string,
): string {
  const canonicalBase = ensureVerifiedStorageRoot(storageRoot, trustedDataDir);
  const candidate = path.join(canonicalBase, `.del-${taskId}`);
  return validateStagedPath(candidate, storageRoot, trustedDataDir);
}

export function inspectMediaFilePresence(
  storageRoot: string,
  relativePath: string,
  stagedPath: string,
  trustedDataDir?: string,
): { originalExists: boolean; stagedExists: boolean } {
  const { targetPath } = resolveContainedMediaPath(
    storageRoot,
    relativePath,
    trustedDataDir,
  );
  const origStat = lstatOrNull(targetPath);
  if (origStat && (origStat.isSymbolicLink() || !origStat.isFile())) {
    throw new MediaSecurityError(
      "SYMLINK_NOT_ALLOWED",
      403,
      "Tệp gốc không hợp lệ hoặc là symlink.",
    );
  }

  let stagedExists = false;
  if (stagedPath) {
    const verifiedStaged = validateStagedPath(
      stagedPath,
      storageRoot,
      trustedDataDir,
    );
    const stagedStat = lstatOrNull(verifiedStaged);
    if (stagedStat) {
      if (stagedStat.isSymbolicLink() || !stagedStat.isFile()) {
        throw new MediaSecurityError(
          "SYMLINK_NOT_ALLOWED",
          403,
          "Tệp cách ly không hợp lệ hoặc là symlink.",
        );
      }
      stagedExists = true;
    }
  }

  return {
    originalExists: origStat !== null,
    stagedExists,
  };
}

export function stageMediaFileForDeletion(
  storageRoot: string,
  relativePath: string,
  trustedDataDir?: string,
  explicitStagedPath?: string,
): string | null {
  const { canonicalBase, targetPath } = resolveContainedMediaPath(
    storageRoot,
    relativePath,
    trustedDataDir,
  );
  const stat = lstatOrNull(targetPath);
  if (!stat) {
    return null;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new MediaSecurityError(
      "SYMLINK_NOT_ALLOWED",
      403,
      "Không được phép xóa liên kết biểu tượng.",
    );
  }

  const stagedPath = explicitStagedPath
    ? validateStagedPath(explicitStagedPath, storageRoot, trustedDataDir)
    : path.join(canonicalBase, `.del-${crypto.randomUUID()}`);
  fs.renameSync(targetPath, stagedPath);
  return stagedPath;
}

const STAGED_FILENAME_REGEX = /^\.del-[0-9a-f-]{36}$/i;

export function validateStagedPath(
  stagedPath: string,
  storageRoot: string,
  trustedDataDir?: string,
): string {
  const canonicalBase = ensureVerifiedStorageRoot(storageRoot, trustedDataDir);
  const resolvedStaged = path.resolve(stagedPath);
  const baseName = path.basename(resolvedStaged);
  if (!STAGED_FILENAME_REGEX.test(baseName)) {
    throw new MediaSecurityError(
      "INVALID_STAGED_PATH",
      403,
      "Tên tệp cách ly không hợp lệ.",
    );
  }
  const parentDir = path.dirname(resolvedStaged);
  const parentStat = lstatOrNull(parentDir);
  if (!parentStat || parentStat.isSymbolicLink() || !parentStat.isDirectory()) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Thư mục chứa tệp cách ly không hợp lệ.",
    );
  }
  const realParent = fs.realpathSync(parentDir);
  if (realParent !== canonicalBase) {
    throw new MediaSecurityError(
      "PATH_ESCAPE_DETECTED",
      403,
      "Đường dẫn tệp cách ly nằm ngoài thư mục lưu trữ cho phép.",
    );
  }
  return path.join(canonicalBase, baseName);
}

export function commitStagedMediaDeletion(
  stagedPath: string,
  storageRoot?: string,
  trustedDataDir?: string,
): boolean {
  const verifiedPath =
    storageRoot !== undefined
      ? validateStagedPath(stagedPath, storageRoot, trustedDataDir)
      : stagedPath;

  const stat = lstatOrNull(verifiedPath);
  if (!stat) {
    return false;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new MediaSecurityError(
      "SYMLINK_NOT_ALLOWED",
      403,
      "Không được phép xóa liên kết biểu tượng hoặc thư mục.",
    );
  }
  fs.unlinkSync(verifiedPath);
  return true;
}

export function restoreStagedMediaFile(
  stagedPath: string,
  storageRoot: string,
  relativePath: string,
  trustedDataDir?: string,
): void {
  const verifiedStaged = validateStagedPath(
    stagedPath,
    storageRoot,
    trustedDataDir,
  );
  const { targetPath } = resolveContainedMediaPath(
    storageRoot,
    relativePath,
    trustedDataDir,
  );
  if (lstatOrNull(targetPath)) {
    throw new MediaSecurityError(
      "RESTORE_TARGET_EXISTS",
      409,
      "Không thể khôi phục tệp vì đường dẫn đích đã tồn tại tệp khác.",
    );
  }
  if (lstatOrNull(verifiedStaged)) {
    fs.renameSync(verifiedStaged, targetPath);
  }
}

export function deleteContainedMediaFile(
  storageRoot: string,
  relativePath: string,
  trustedDataDir?: string,
): void {
  const staged = stageMediaFileForDeletion(
    storageRoot,
    relativePath,
    trustedDataDir,
  );
  if (staged) {
    commitStagedMediaDeletion(staged);
  }
}

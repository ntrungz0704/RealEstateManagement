import path from "node:path";

/**
 * Wave 0 Path Safety Utility (Lexical Protection Only).
 *
 * - IMPLEMENTED: Lexical path normalization (Windows `\` -> `/`) and lexical
 *   path traversal rejection (`..`, drive letters, absolute paths).
 * - LIMITATION: Does NOT protect against symlink-based path escapes because
 *   it does not resolve filesystem symlinks (`fs.realpathSync` / `lstat`).
 * - RECOMMENDATION FOR PBI-004 (Media Upload): Before reading/writing uploaded
 *   files on disk, resolve both `baseDir` and the target parent directory with
 *   `fs.realpathSync`, verify containment again, and reject symlink entries.
 */
export function normalizeRelativePath(inputPath: string): string {
  const replaced = inputPath.replace(/\\/g, "/").trim();
  if (!replaced || replaced.startsWith("/") || /^[a-zA-Z]:/.test(replaced)) {
    throw new Error("Đường dẫn tương đối không hợp lệ.");
  }
  const normalized = path.posix.normalize(replaced);
  if (
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.includes("/../")
  ) {
    throw new Error(
      "Phát hiện đường dẫn vượt phạm vi cho phép (path traversal).",
    );
  }
  return normalized;
}

/**
 * Resolves a relative path safely inside a base directory, throwing if it escapes.
 */
export function resolveSafePath(baseDir: string, relativePath: string): string {
  const safeRel = normalizeRelativePath(relativePath);
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeRel);
  const relCheck = path.relative(resolvedBase, resolvedTarget);
  if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
    throw new Error("Đường dẫn đích nằm ngoài thư mục dữ liệu cục bộ.");
  }
  return resolvedTarget;
}

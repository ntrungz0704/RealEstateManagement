import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT_VERSION,
  BackupManifestError,
  createGenerationId,
  isValidGenerationId,
  normalizeManifestRelativePath,
  parseBackupManifest,
  verifyManifestGenerationMatch,
} from "./backup.manifest.js";

const VALID_SHA = "a".repeat(64);

function makeValidManifest(overrides: Record<string, unknown> = {}) {
  return {
    backupFormatVersion: BACKUP_FORMAT_VERSION,
    appVersion: "0.1.0",
    schemaVersion: "2026-12-18",
    generationId: createGenerationId(),
    createdAt: new Date().toISOString(),
    files: [
      { relativePath: "database.sqlite", sizeBytes: 4096, sha256: VALID_SHA },
      {
        relativePath: "media/prop-1/photo.jpg",
        sizeBytes: 1024,
        sha256: VALID_SHA,
      },
    ],
    ...overrides,
  };
}

describe("WP-01 Backup Manifest & Generation ID", () => {
  it("generates and validates cryptographically secure generation IDs", () => {
    const g1 = createGenerationId();
    const g2 = createGenerationId();
    expect(g1).not.toBe(g2);
    expect(isValidGenerationId(g1)).toBe(true);
    expect(isValidGenerationId("gen_invalid")).toBe(false);
    expect(isValidGenerationId(123)).toBe(false);
  });

  it("parses a valid manifest with nested relative paths", () => {
    const raw = makeValidManifest();
    const parsed = parseBackupManifest(raw);
    expect(parsed.backupFormatVersion).toBe(1);
    expect(parsed.files).toHaveLength(2);
    expect(parsed.files[1]?.relativePath).toBe("media/prop-1/photo.jpg");
  });

  it("rejects missing fields, invalid version, invalid checksum, negative size, and extra keys", () => {
    expect(() =>
      parseBackupManifest(makeValidManifest({ backupFormatVersion: 2 })),
    ).toThrow(BackupManifestError);
    expect(() =>
      parseBackupManifest(makeValidManifest({ generationId: "bad" })),
    ).toThrow(BackupManifestError);
    expect(() =>
      parseBackupManifest(
        makeValidManifest({
          files: [{ relativePath: "a.txt", sizeBytes: 1, sha256: "xyz" }],
        }),
      ),
    ).toThrow(BackupManifestError);
    expect(() =>
      parseBackupManifest(
        makeValidManifest({
          files: [{ relativePath: "a.txt", sizeBytes: -5, sha256: VALID_SHA }],
        }),
      ),
    ).toThrow(BackupManifestError);
    expect(() =>
      parseBackupManifest(makeValidManifest({ unexpectedField: true })),
    ).toThrow(BackupManifestError);
  });

  it("rejects unsafe, absolute, Windows drive, UNC, traversal, duplicate, and empty paths", () => {
    const unsafePaths = [
      "",
      "   ",
      "/etc/passwd",
      "C:\\Windows\\system32\\cmd.exe",
      "C:/Users/test/file.txt",
      "\\\\server\\share\\file.txt",
      "//server/share/file.txt",
      "../secret.txt",
      "media/../../secret.txt",
      "media\\prop\\photo.jpg",
      "media/./photo.jpg",
    ];
    for (const p of unsafePaths) {
      expect(() => normalizeManifestRelativePath(p)).toThrow(
        BackupManifestError,
      );
    }

    expect(() =>
      parseBackupManifest(
        makeValidManifest({
          files: [
            { relativePath: "media/a.jpg", sizeBytes: 10, sha256: VALID_SHA },
            { relativePath: "media/a.jpg", sizeBytes: 10, sha256: VALID_SHA },
          ],
        }),
      ),
    ).toThrow(BackupManifestError);
  });

  it("verifies DB and media manifest generation and schema compatibility", () => {
    const m1 = parseBackupManifest(makeValidManifest());
    const m2 = parseBackupManifest(
      makeValidManifest({ generationId: m1.generationId }),
    );
    expect(() => verifyManifestGenerationMatch(m1, m2)).not.toThrow();

    const mDiffGen = parseBackupManifest(makeValidManifest());
    expect(() => verifyManifestGenerationMatch(m1, mDiffGen)).toThrow(
      BackupManifestError,
    );

    const mDiffSchema = parseBackupManifest(
      makeValidManifest({
        generationId: m1.generationId,
        schemaVersion: "v99",
      }),
    );
    expect(() => verifyManifestGenerationMatch(m1, mDiffSchema)).toThrow(
      BackupManifestError,
    );
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import {
  normalizeExternalImageUrl,
  PropertyImageService,
} from "../src/modules/property/propertyImage.service.js";

describe("WP-IMAGE-01 Phase 1 — Property Image Intelligence & Media Pipeline", () => {
  let built: BuiltApp;
  let cookie: string;
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-prop-img-"));
    built = await buildApp({
      env: {
        NODE_ENV: "test",
        HOST: "127.0.0.1",
        PORT: 0,
        DATABASE_PATH: ":memory:",
        DATA_DIR: tmpDir,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
      logger: false,
    });

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "Password123!" },
    });
    expect(setupRes.statusCode).toBe(201);

    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "admin", password: "Password123!" },
    });
    expect(loginRes.statusCode).toBe(200);
    const setCookie = loginRes.headers["set-cookie"];
    cookie = Array.isArray(setCookie) ? setCookie[0]! : String(setCookie ?? "");
  }, 30000);

  afterAll(async () => {
    await built?.app.close();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("normalizeExternalImageUrl enforces HTTPS-only, strips tracking params, and rejects private/SSRF hosts", () => {
    expect(
      normalizeExternalImageUrl(
        "https://cdn.example.com/photos/house1.jpg?utm_source=fb&fbclid=123&w=800#top",
      ),
    ).toBe("https://cdn.example.com/photos/house1.jpg?w=800");

    expect(normalizeExternalImageUrl("http://cdn.example.com/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://localhost/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://127.0.0.1/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://192.168.1.10/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://169.254.169.254/latest")).toBeNull();
    expect(normalizeExternalImageUrl("https://[::1]/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://[::ffff:127.0.0.1]/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://[fe80::1]/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://2130706433/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://server.local/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("javascript:alert(1)")).toBeNull();
  });

  it("applyPropertyImageMigrations is idempotent on repeated execution", async () => {
    await expect(
      applyPropertyImageMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
    await expect(
      applyPropertyImageMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
  });

  it("confirmCreate persists approvedImageUrls idempotently with PERMISSION_REQUIRED default and isPrimary=false", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/api/v1/collection/confirm-create",
      headers: { cookie },
      payload: {
        sourceUrl: "https://example.com/listing/123",
        title: "Nhà phố Tân Sơn Nhất 65m2",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_500_000_000,
        areaSqm: 65,
        approvedImageUrls: [
          "https://cdn.example.com/img1.jpg?utm_source=test",
          "https://cdn.example.com/img1.jpg?fbclid=xyz", // duplicate after normalization
          "https://cdn.example.com/img2.jpg",
          "http://insecure.example.com/img3.jpg", // rejected (non-HTTPS)
          "https://127.0.0.1/ssrf.jpg", // rejected (private host)
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const propertyId = res.json().data.propertyId as string;

    const imgRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/images`,
      headers: { cookie },
    });
    expect(imgRes.statusCode).toBe(200);
    const items = imgRes.json().data as Array<{
      id: string;
      originType: string;
      isPrimary: boolean;
      authorizationStatus: string;
      displayPermission: string;
      canDisplayImage: boolean;
      canUseForMarketing: boolean;
      originalUrl: string;
    }>;

    // Only 2 valid unique HTTPS URLs persisted
    expect(items.length).toBe(2);
    for (const item of items) {
      expect(item.originType).toBe("EXTERNAL_DISCOVERED");
      expect(item.isPrimary).toBe(false);
      expect(item.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(item.displayPermission).toBe("PERMISSION_REQUIRED");
      expect(item.canDisplayImage).toBe(false);
      expect(item.canUseForMarketing).toBe(false);
    }

    // Batch thumbnails must NOT expose PERMISSION_REQUIRED external refs
    const thumbRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties/thumbnails/batch",
      headers: { cookie },
      payload: { propertyIds: [propertyId] },
    });
    expect(thumbRes.statusCode).toBe(200);
    expect(thumbRes.json().data[propertyId]).toMatchObject({
      thumbnailUrl: null,
      displayableCount: 0,
      pendingPermissionCount: 2,
      totalCount: 2,
    });

    // Soft-remove first image reference
    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${propertyId}/images/${items[0]!.id}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);

    const afterDel = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/images`,
      headers: { cookie },
    });
    expect(afterDel.json().data.length).toBe(1);
  });

  it("prevents arbitrary approvedImageUrls injection when rawExtracted.imageUrls is present", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/api/v1/collection/confirm-create",
      headers: { cookie },
      payload: {
        sourceUrl: "https://example.com/listing/scan-bound",
        title: "Nhà phố scan bound",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        rawExtracted: {
          imageUrls: ["https://cdn.example.com/legit-scan-photo.jpg"],
        },
        approvedImageUrls: [
          "https://cdn.example.com/legit-scan-photo.jpg",
          "https://evil.example.com/injected-not-in-scan.jpg",
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const propertyId = res.json().data.propertyId as string;

    const imgRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/images`,
      headers: { cookie },
    });
    const items = imgRes.json().data as Array<{ originalUrl: string }>;
    expect(items.length).toBe(1);
    expect(items[0]?.originalUrl).toBe("https://cdn.example.com/legit-scan-photo.jpg");
  });

  it("preserves legacy property_media rows intact after applyPropertyImageMigrations", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Legacy Media Property",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
      },
    });
    const pid = createRes.json().data.id as string;
    const now = new Date().toISOString();
    await built.dbConn.client.execute({
      sql: `INSERT INTO property_media (id, property_id, media_type, category, file_name, relative_file_path, mime_type, file_size_bytes, checksum_sha256, is_primary, sort_order, uploaded_at)
            VALUES (?, ?, 'IMAGE', 'EXTERIOR', 'legacy.jpg', ?, 'image/jpeg', 12345, 'abc123', 1, 0, ?)`,
      args: ["00000000-0000-4000-8000-000000000099", pid, `media/${pid}/legacy.jpg`, now],
    });

    // Re-run migration idempotently
    await applyPropertyImageMigrations(built.dbConn.client);

    const imgRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${pid}/images`,
      headers: { cookie },
    });
    const items = imgRes.json().data as Array<{
      recordSource: string;
      canDisplayImage: boolean;
      canUseForMarketing: boolean;
      isPrimary: boolean;
    }>;
    expect(items.length).toBe(1);
    expect(items[0]?.recordSource).toBe("LOCAL_MEDIA");
    expect(items[0]?.canDisplayImage).toBe(true);
    expect(items[0]?.canUseForMarketing).toBe(true);
    expect(items[0]?.isPrimary).toBe(true);
  });

  it("synthetic 5,000-property scale benchmark (15,000 image rows): batch thumbnail lookup for 50-row page completes in < 100ms", async () => {
    const svc = new PropertyImageService(built.dbConn.db);
    const now = new Date().toISOString();
    const samplePageIds: string[] = [];

    // Fast bulk insert 5,000 properties + 15,000 image refs in SQLite transactions
    const batchSize = 500;
    for (let b = 0; b < 10; b++) {
      const propStmts: Array<{ sql: string; args: (string | number | null)[] }> = [];
      const imgStmts: Array<{ sql: string; args: (string | number | null)[] }> = [];
      for (let i = 0; i < batchSize; i++) {
        const idx = b * batchSize + i;
        const pid = `prop-bench-${idx}`;
        if (idx < 50) samplePageIds.push(pid);
        propStmts.push({
          sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, verification_status, created_at, updated_at)
                VALUES (?, ?, ?, 'SALE', 'TOWNHOUSE', 'AVAILABLE', 'UNVERIFIED', ?, ?)`,
          args: [pid, `BENCH-${idx}`, `Bench Prop ${idx}`, now, now],
        });
        for (let k = 0; k < 3; k++) {
          imgStmts.push({
            sql: `INSERT INTO property_images (id, property_id, origin_type, original_url, normalized_url, display_order, is_primary, image_role, status, discovered_at, extraction_method, authorization_status, display_permission, cache_permission, retention_permission, created_at, updated_at)
                  VALUES (?, ?, 'EXTERNAL_DISCOVERED', ?, ?, ?, 0, 'GENERAL', 'ACTIVE', ?, 'SINGLE_URL_SCAN', 'PERMISSION_REQUIRED', 'PERMISSION_REQUIRED', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', ?, ?)`,
            args: [
              `img-bench-${idx}-${k}`,
              pid,
              `https://cdn.example.com/b/${idx}/${k}.jpg`,
              `https://cdn.example.com/b/${idx}/${k}.jpg`,
              k,
              now,
              now,
              now,
            ],
          });
        }
      }
      await built.dbConn.client.batch(propStmts, "write");
      await built.dbConn.client.batch(imgStmts, "write");
    }

    const start = performance.now();
    const map = await svc.getPrimaryThumbnailsBatch(samplePageIds);
    const elapsedMs = performance.now() - start;

    expect(typeof map).toBe("object");
    expect(elapsedMs).toBeLessThan(100);
  }, 30000);
});

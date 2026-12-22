import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  properties,
  propertyImages,
  propertyMedia,
} from "../src/core/db/schema.js";

describe("WP-IMAGE-01G — Marketing Authorized-Image Picker & 403 Guard", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it("returns only commercially authorized images and rejects unapproved images with 403", async () => {
    const dbPath = path.join(os.tmpdir(), `wp-img-01g-${randomUUID()}.db`);
    const built = await buildApp({
      env: { ...loadEnv(), NODE_ENV: "test", DATABASE_PATH: dbPath },
      logger: false,
    });
    cleanups.push(async () => {
      await built.app.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        try {
          if (fs.existsSync(`${dbPath}${suffix}`)) {
            fs.rmSync(`${dbPath}${suffix}`, { force: true });
          }
        } catch {
          // Windows handle release delay
        }
      }
    });

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "StrongPassword123!" },
    });
    const rawCookie = Array.isArray(setupRes.headers["set-cookie"])
      ? setupRes.headers["set-cookie"][0]!
      : String(setupRes.headers["set-cookie"] ?? "");
    const cookie = rawCookie.split(";")[0] ?? "";

    const db = built.dbConn.db;
    const now = new Date().toISOString();
    const propId = randomUUID();
    await db.insert(properties).values({
      id: propId,
      code: "BDS-8001",
      title: "Nhà phố kiểm thử Marketing Image Picker",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      availabilityStatus: "FOR_SALE",
      verificationStatus: "UNVERIFIED",
      notes: "",
      createdAt: now,
      updatedAt: now,
    });

    const localMediaId = randomUUID();
    await db.insert(propertyMedia).values({
      id: localMediaId,
      propertyId: propId,
      mediaType: "IMAGE",
      category: "GENERAL",
      fileName: "owned.jpg",
      relativeFilePath: "owned.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 1024,
      checksumSha256: "abc",
      isPrimary: false,
      sortOrder: 0,
      uploadedAt: now,
    });

    const unapprovedExtId = randomUUID();
    const approvedExtId = randomUUID();
    await db.insert(propertyImages).values([
      {
        id: unapprovedExtId,
        propertyId: propId,
        originType: "EXTERNAL_DISCOVERED",
        originalUrl: "https://cdn.example.com/unapproved.jpg",
        normalizedUrl: "https://cdn.example.com/unapproved.jpg",
        displayOrder: 1,
        isPrimary: false,
        imageRole: "GENERAL",
        status: "ACTIVE",
        discoveredAt: now,
        extractionMethod: "EXCEL_CSV_IMPORT",
        authorizationStatus: "PERMISSION_REQUIRED",
        displayPermission: "PERMISSION_REQUIRED",
        cachePermission: "PERMISSION_REQUIRED",
        retentionPermission: "NOT_ALLOWED",
        commercialReusePermission: "NOT_ALLOWED",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: approvedExtId,
        propertyId: propId,
        originType: "EXTERNAL_DISCOVERED",
        originalUrl: "https://cdn.example.com/approved.jpg",
        normalizedUrl: "https://cdn.example.com/approved.jpg",
        displayOrder: 2,
        isPrimary: false,
        imageRole: "GENERAL",
        status: "ACTIVE",
        discoveredAt: now,
        extractionMethod: "SINGLE_URL_SCAN",
        authorizationStatus: "VERIFIED_ALLOWED",
        displayPermission: "VERIFIED_ALLOWED",
        cachePermission: "VERIFIED_ALLOWED",
        retentionPermission: "VERIFIED_ALLOWED",
        commercialReusePermission: "VERIFIED_ALLOWED",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // 1. Eligible list excludes unapproved external image
    const listRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/marketing/properties/${propId}/eligible-images`,
      headers: { cookie },
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = listRes.json().data as {
      items: Array<{ id: string }>;
      eligibleCount: number;
      ineligibleCount: number;
    };
    expect(listBody.eligibleCount).toBe(2);
    expect(listBody.ineligibleCount).toBe(1);
    expect(listBody.items.map((i) => i.id).sort()).toEqual(
      [localMediaId, approvedExtId].sort(),
    );

    // 2. Unapproved image rejected with 403
    const rejectRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propId}/validate-images`,
      headers: { cookie },
      payload: { imageIds: [localMediaId, unapprovedExtId] },
    });
    expect(rejectRes.statusCode).toBe(403);
    expect(rejectRes.json().error.code).toBe("MARKETING_IMAGE_NOT_AUTHORIZED");

    // 3. Approved images pass validation with 200
    const okRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propId}/validate-images`,
      headers: { cookie },
      payload: { imageIds: [localMediaId, approvedExtId] },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().data.authorized).toBe(true);
  });
});

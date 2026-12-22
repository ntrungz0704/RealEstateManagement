import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  properties,
  propertyImages,
  propertySources,
  sourceRecords,
} from "../src/core/db/schema.js";
import { ImageRecoveryService } from "../src/modules/property/imageRecovery.service.js";

describe("WP-IMAGE-01H & 01I — Legacy Property Image Recovery & Coverage Metrics", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupIsolatedDb() {
    const dbPath = path.join(os.tmpdir(), `wp-img-01h-${randomUUID()}.db`);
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
    return built;
  }

  it("classifies legacy properties accurately, respects auth-gated domains, supports dry-run, and recovers payload URLs idempotently", async () => {
    const { dbConn } = await setupIsolatedDb();
    const db = dbConn.db;
    const now = new Date().toISOString();

    const srcId = randomUUID();
    await db.insert(propertySources).values({
      id: srcId,
      name: "Legacy Source",
      normalizedName: "legacy source",
      sourceType: "EXCEL_IMPORT",
      trustScore: 3,
      isActive: true,
      notes: "",
      createdAt: now,
      updatedAt: now,
    });

    const pPayload = randomUUID();
    const pAuthGated = randomUUID();
    const pPublic = randomUUID();
    const pNoSrc = randomUUID();

    await db.insert(properties).values([
      {
        id: pPayload,
        code: "BDS-9001",
        title: "Nhà có URL ảnh trong raw_payload",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "FOR_SALE",
        verificationStatus: "UNVERIFIED",
        sourceId: srcId,
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: pAuthGated,
        code: "BDS-9002",
        title: "Nhà Thiên Khôi yêu cầu đăng nhập",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "FOR_SALE",
        verificationStatus: "UNVERIFIED",
        sourceId: srcId,
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: pPublic,
        code: "BDS-9003",
        title: "Nhà nguồn công khai",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "FOR_SALE",
        verificationStatus: "UNVERIFIED",
        sourceId: srcId,
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: pNoSrc,
        code: "BDS-9004",
        title: "Nhà không có nguồn",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "FOR_SALE",
        verificationStatus: "UNVERIFIED",
        sourceId: null,
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.insert(sourceRecords).values([
      {
        id: randomUUID(),
        sourceId: srcId,
        propertyId: pPayload,
        externalUrl: "https://example.com/listing/9001",
        rawPayload: JSON.stringify({
          "Link ảnh":
            "https://cdn.example.com/9001-a.jpg | https://cdn.example.com/9001-b.png | http://insecure.example.com/bad.jpg",
        }),
        normalizedPayload: "{}",
        status: "LINKED",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        sourceId: srcId,
        propertyId: pAuthGated,
        externalUrl: "https://proptech.thienkhoi.com/listing/9002",
        rawPayload: JSON.stringify({ "Tiêu đề": "Thiên Khôi" }),
        normalizedPayload: "{}",
        status: "LINKED",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        sourceId: srcId,
        propertyId: pPublic,
        externalUrl: "https://batdongsan.com.vn/listing/9003",
        rawPayload: JSON.stringify({ "Tiêu đề": "BDS" }),
        normalizedPayload: "{}",
        status: "LINKED",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const svc = new ImageRecoveryService(db);

    // 1. Coverage metrics before recovery
    const beforeMetrics = await svc.getCoverageMetrics();
    expect(beforeMetrics.totalProperties).toBe(4);
    expect(beforeMetrics.propertiesWithoutImages).toBe(4);
    expect(beforeMetrics.propertiesWithSourceUrl).toBe(3);
    expect(
      beforeMetrics.domainBreakdown.find(
        (d) => d.domain === "proptech.thienkhoi.com",
      )?.authGated,
    ).toBe(true);

    // 2. Dry-run analysis & batch (0 DB mutations)
    const dryRes = await svc.recoverBatch({ dryRun: true });
    expect(dryRes.dryRun).toBe(true);
    expect(dryRes.recoveredPropertiesCount).toBe(1);
    expect(dryRes.insertedImagesCount).toBe(2);
    expect(dryRes.needsManualReviewCount).toBe(1);
    const dbAfterDry = await db.select().from(propertyImages);
    expect(dbAfterDry).toHaveLength(0);

    // 3. Execute recovery on isolated DB
    const execRes = await svc.recoverBatch({ dryRun: false });
    expect(execRes.dryRun).toBe(false);
    expect(execRes.recoveredPropertiesCount).toBe(1);
    expect(execRes.insertedImagesCount).toBe(2);
    expect(execRes.needsManualReviewCount).toBe(1);

    const persisted = await db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, pPayload));
    expect(persisted).toHaveLength(2);
    for (const img of persisted) {
      expect(img.extractionMethod).toBe("LEGACY_PAYLOAD_RECOVERY");
      expect(img.isPrimary).toBe(false);
      expect(img.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(img.displayPermission).toBe("PERMISSION_REQUIRED");
      expect(img.retentionPermission).toBe("NOT_ALLOWED");
      expect(img.commercialReusePermission).toBe("NOT_ALLOWED");
    }

    // 4. Retry is idempotent (0 new inserts)
    const retryRes = await svc.recoverBatch({ dryRun: false });
    expect(retryRes.insertedImagesCount).toBe(0);
    expect(retryRes.recoveredPropertiesCount).toBe(0);
  });
});

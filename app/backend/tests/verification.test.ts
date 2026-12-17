import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  applyAuthMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../src/core/db/migrate.js";
import {
  properties,
  propertyFeatures,
  propertyHistory,
  propertyLocations,
  propertyVerifications,
} from "../src/core/db/schema.js";
import { createSqliteConnection } from "../src/core/db/sqlite.js";
import { VerificationService } from "../src/modules/property/verification.service.js";
import { VERIFICATION_GROUPS } from "../src/modules/property/verificationConstants.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-005 Property Verification (6 groups, 4 statuses, VerifiedAt, PropertyHistory)", () => {
  let built: BuiltApp | undefined;
  const tempDirs: string[] = [];

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Ignore Windows file-handle cleanup EPERM
      }
    }
  });

  async function setupApp(clockFn?: () => Date) {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
    });
    built = await buildApp({ env, logger: false, clock: clockFn });
    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    return {
      app: built.app,
      db: built.dbConn.db,
      cookie: extractCookie(setupRes.headers["set-cookie"]),
    };
  }

  async function createSampleProperty(
    app: BuiltApp["app"],
    cookie: string,
  ): Promise<string> {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố 4 tầng Quận 7",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 7800000000,
        areaSqm: 100,
        availabilityStatus: "FOR_SALE",
        location: {
          province: "TP.HCM",
          district: "Quận 7",
          fullAddress: "123 Nguyễn Thị Thập, Quận 7",
        },
        customFields: [{ fieldKey: "bedrooms", fieldValue: "4" }],
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json().data.id as string;
  }

  it("enforces authentication (401) across all verification endpoints", async () => {
    const { app, cookie } = await setupApp();
    const propertyId = await createSampleProperty(app, cookie);

    const getRes = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/verification`,
    });
    expect(getRes.statusCode).toBe(401);

    const patchGroupRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      payload: { status: "VERIFIED" },
    });
    expect(patchGroupRes.statusCode).toBe(401);

    const patchOverallRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification`,
      payload: { verificationStatus: "VERIFIED" },
    });
    expect(patchOverallRes.statusCode).toBe(401);
  });

  it("retrieves all 6 predefined groups with UNVERIFIED defaults and avoids duplicates on repeated calls", async () => {
    const { app, db, cookie } = await setupApp();
    const propertyId = await createSampleProperty(app, cookie);

    const res1 = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/verification`,
      headers: { cookie },
    });
    expect(res1.statusCode).toBe(200);
    const data1 = res1.json().data;
    expect(data1.propertyId).toBe(propertyId);
    expect(data1.verificationStatus).toBe("UNVERIFIED");
    expect(data1.groups).toHaveLength(6);
    expect(
      data1.groups.map(
        (g: { verificationGroup: string }) => g.verificationGroup,
      ),
    ).toEqual([...VERIFICATION_GROUPS]);
    expect(data1.summary).toEqual({
      totalGroups: 6,
      verifiedCount: 0,
      inProgressCount: 0,
      needsReverificationCount: 0,
      unverifiedCount: 6,
      pendingGroups: [...VERIFICATION_GROUPS],
    });

    // Repeated GET does not create duplicates
    const res2 = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/verification`,
      headers: { cookie },
    });
    expect(res2.statusCode).toBe(200);

    const dbRows = await db
      .select()
      .from(propertyVerifications)
      .where(eq(propertyVerifications.propertyId, propertyId));
    expect(dbRows).toHaveLength(6);
  });

  it("rejects invalid group, invalid status, mass assignment, client VerifiedAt, and missing/soft-deleted properties", async () => {
    const { app, cookie } = await setupApp();
    const propertyId = await createSampleProperty(app, cookie);

    // Invalid group
    const badGroup = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/UNKNOWN_GROUP`,
      headers: { cookie },
      payload: { status: "VERIFIED" },
    });
    expect(badGroup.statusCode).toBe(400);

    // Invalid status (e.g. legacy ISSUE_FOUND or unknown)
    const badStatus = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: { status: "ISSUE_FOUND" },
    });
    expect(badStatus.statusCode).toBe(400);

    // Client-supplied VerifiedAt or unrelated property field rejected (.strict())
    const massAssignVerifiedAt = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        status: "VERIFIED",
        verifiedAt: "2020-01-01T00:00:00.000Z",
      },
    });
    expect(massAssignVerifiedAt.statusCode).toBe(400);

    const massAssignPrice = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        status: "VERIFIED",
        priceVnd: 1000,
      },
    });
    expect(massAssignPrice.statusCode).toBe(400);

    // Empty body rejected
    const emptyBody = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {},
    });
    expect(emptyBody.statusCode).toBe(400);

    // Missing property (404)
    const missingId = "11111111-1111-4111-8111-111111111111";
    const missingGet = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${missingId}/verification`,
      headers: { cookie },
    });
    expect(missingGet.statusCode).toBe(404);

    const missingPatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${missingId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: { status: "VERIFIED" },
    });
    expect(missingPatch.statusCode).toBe(404);

    // Soft-deleted property (404)
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${propertyId}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);

    const deletedGet = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/verification`,
      headers: { cookie },
    });
    expect(deletedGet.statusCode).toBe(404);

    const deletedPatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: { status: "VERIFIED" },
    });
    expect(deletedPatch.statusCode).toBe(404);
  });

  it("updates status & Vietnamese note, sets/updates VerifiedAt, preserves VerifiedAt on NEEDS_REVERIFICATION, keeps unrelated property fields intact, and writes PropertyHistory", async () => {
    let currentTime = new Date("2026-12-18T10:00:00.000Z");
    const { app, db, cookie } = await setupApp(() => currentTime);
    const propertyId = await createSampleProperty(app, cookie);

    // 1. Transition LEGAL_STATUS -> VERIFIED with Vietnamese note
    const res1 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        status: "VERIFIED",
        note: "Đã đối chiếu sổ hồng bản gốc tại văn phòng công chứng",
        changeReason: "Kiểm tra pháp lý đợt 1",
      },
    });
    expect(res1.statusCode).toBe(200);
    const d1 = res1.json().data;
    const legal1 = d1.groups.find(
      (g: { verificationGroup: string }) =>
        g.verificationGroup === "LEGAL_STATUS",
    );
    expect(legal1.status).toBe("VERIFIED");
    expect(legal1.note).toBe(
      "Đã đối chiếu sổ hồng bản gốc tại văn phòng công chứng",
    );
    expect(legal1.verifiedAt).toBe("2026-12-18T10:00:00.000Z");
    // Overall Property.VerificationStatus is NOT silently overwritten
    expect(d1.verificationStatus).toBe("UNVERIFIED");

    // 2. Note-only update on already VERIFIED group preserves VerifiedAt
    currentTime = new Date("2026-12-18T11:15:00.000Z");
    const resNoteOnly = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        status: "VERIFIED",
        note: "Đã xác minh bổ sung quy hoạch",
      },
    });
    expect(resNoteOnly.statusCode).toBe(200);
    const legalNoteOnly = resNoteOnly
      .json()
      .data.groups.find(
        (g: { verificationGroup: string }) =>
          g.verificationGroup === "LEGAL_STATUS",
      );
    expect(legalNoteOnly.verifiedAt).toBe("2026-12-18T10:00:00.000Z");

    // 2b. Explicit re-verify on VERIFIED group at a later timestamp -> VerifiedAt updates
    currentTime = new Date("2026-12-18T12:30:00.000Z");
    const res2 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        reverify: true,
      },
    });
    expect(res2.statusCode).toBe(200);
    const legal2 = res2
      .json()
      .data.groups.find(
        (g: { verificationGroup: string }) =>
          g.verificationGroup === "LEGAL_STATUS",
      );
    expect(legal2.verifiedAt).toBe("2026-12-18T12:30:00.000Z");

    // 3. Transition away from VERIFIED -> NEEDS_REVERIFICATION preserves latest VerifiedAt
    currentTime = new Date("2026-12-18T15:00:00.000Z");
    const res3 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/LEGAL_STATUS`,
      headers: { cookie },
      payload: {
        status: "NEEDS_REVERIFICATION",
        note: "Chủ nhà báo vừa gia hạn thế chấp",
      },
    });
    expect(res3.statusCode).toBe(200);
    const legal3 = res3
      .json()
      .data.groups.find(
        (g: { verificationGroup: string }) =>
          g.verificationGroup === "LEGAL_STATUS",
      );
    expect(legal3.status).toBe("NEEDS_REVERIFICATION");
    expect(legal3.verifiedAt).toBe("2026-12-18T12:30:00.000Z");

    // 4. Verify unrelated Property fields remain completely unchanged
    const propRow = (
      await db.select().from(properties).where(eq(properties.id, propertyId))
    )[0]!;
    expect(propRow.availabilityStatus).toBe("FOR_SALE");
    expect(propRow.transactionType).toBe("SALE");
    expect(propRow.priceVnd).toBe(7800000000);
    expect(propRow.areaSqm).toBe(100);
    expect(propRow.verificationStatus).toBe("UNVERIFIED");

    const locRows = await db
      .select()
      .from(propertyLocations)
      .where(eq(propertyLocations.propertyId, propertyId));
    expect(locRows[0]?.district).toBe("Quận 7");

    const featRows = await db
      .select()
      .from(propertyFeatures)
      .where(eq(propertyFeatures.propertyId, propertyId));
    expect(featRows[0]?.fieldValue).toBe("4");

    // 5. Verify overall verification status endpoint writes PropertyHistory too
    const overallRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification`,
      headers: { cookie },
      payload: {
        verificationStatus: "IN_PROGRESS",
        changeReason: "Đang rà soát toàn bộ hồ sơ",
      },
    });
    expect(overallRes.statusCode).toBe(200);
    expect(overallRes.json().data.verificationStatus).toBe("IN_PROGRESS");

    // 6. Inspect PropertyHistory entries (includes PropertyCreated + 4 verification events)
    const historyRows = await db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propertyId));
    expect(historyRows).toHaveLength(6);
    expect(historyRows[0]?.fieldName).toBe("PropertyCreated");
    expect(historyRows[1]?.fieldName).toBe("VerificationGroup:LEGAL_STATUS");
    expect(JSON.parse(historyRows[1]!.oldValue!)).toEqual({
      status: "UNVERIFIED",
      note: "",
    });
    expect(JSON.parse(historyRows[1]!.newValue!)).toEqual({
      status: "VERIFIED",
      note: "Đã đối chiếu sổ hồng bản gốc tại văn phòng công chứng",
    });
    expect(historyRows[1]?.changeReason).toBe("Kiểm tra pháp lý đợt 1");
    expect(historyRows[1]?.changedAt).toBe("2026-12-18T10:00:00.000Z");

    expect(historyRows[5]?.fieldName).toBe("VerificationStatus");
    expect(historyRows[5]?.oldValue).toBe("UNVERIFIED");
    expect(historyRows[5]?.newValue).toBe("IN_PROGRESS");
  });

  it("handles IN_PROGRESS -> VERIFIED, note-only on UNVERIFIED, no-op without duplicate history, and rejects invalid reverify", async () => {
    let currentTime = new Date("2026-12-18T09:00:00.000Z");
    const { app, db, cookie } = await setupApp(() => currentTime);
    const propertyId = await createSampleProperty(app, cookie);

    // 1. Note-only on UNVERIFIED does not set VerifiedAt
    const noteUnverified = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/PRICE`,
      headers: { cookie },
      payload: { note: "Chờ chủ nhà xác nhận giá" },
    });
    expect(noteUnverified.statusCode).toBe(200);
    const price1 = noteUnverified
      .json()
      .data.groups.find(
        (g: { verificationGroup: string }) => g.verificationGroup === "PRICE",
      );
    expect(price1.verifiedAt).toBeNull();

    // 2. Reject reverify: true on non-VERIFIED group
    const badReverify = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/PRICE`,
      headers: { cookie },
      payload: { reverify: true },
    });
    expect(badReverify.statusCode).toBe(400);

    // 3. IN_PROGRESS -> VERIFIED sets VerifiedAt
    await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/PRICE`,
      headers: { cookie },
      payload: { status: "IN_PROGRESS" },
    });
    currentTime = new Date("2026-12-18T09:30:00.000Z");
    const toVerified = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/PRICE`,
      headers: { cookie },
      payload: { status: "VERIFIED" },
    });
    expect(toVerified.statusCode).toBe(200);
    const price2 = toVerified
      .json()
      .data.groups.find(
        (g: { verificationGroup: string }) => g.verificationGroup === "PRICE",
      );
    expect(price2.verifiedAt).toBe("2026-12-18T09:30:00.000Z");

    const historyBeforeNoop = await db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propertyId));

    // 4. No-op update does not create duplicate PropertyHistory record
    const noopRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propertyId}/verification/PRICE`,
      headers: { cookie },
      payload: { status: "VERIFIED", note: "Chờ chủ nhà xác nhận giá" },
    });
    expect(noopRes.statusCode).toBe(200);

    const historyAfterNoop = await db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propertyId));
    expect(historyAfterNoop).toHaveLength(historyBeforeNoop.length);
  });

  it("enforces DB UNIQUE(property_id, verification_group) and rolls back atomically when history write fails", async () => {
    const { app, db, cookie } = await setupApp();
    const propertyId = await createSampleProperty(app, cookie);

    // 1. Attempt duplicate DB insert for (propertyId, LEGAL_STATUS)
    await expect(
      db.insert(propertyVerifications).values({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        propertyId,
        verificationGroup: "LEGAL_STATUS",
        status: "VERIFIED",
        note: "",
        verifiedAt: null,
      }),
    ).rejects.toThrow(/UNIQUE constraint failed/i);

    // 2. Atomic rollback if PropertyHistory insert fails
    const failingService = new VerificationService(
      db,
      () => new Date("2026-12-18T18:00:00.000Z"),
      async () => {
        throw new Error("Simulated property_history write failure");
      },
    );

    await expect(
      failingService.updateVerificationGroup(propertyId, "PRICE", {
        status: "VERIFIED",
        note: "Should rollback",
      }),
    ).rejects.toThrow("Simulated property_history write failure");

    // Verify PRICE group was NOT updated
    const verification =
      await failingService.getPropertyVerification(propertyId);
    const priceGroup = verification.groups.find(
      (g) => g.verificationGroup === "PRICE",
    );
    expect(priceGroup?.status).toBe("UNVERIFIED");
    expect(priceGroup?.note).toBe("");
    expect(priceGroup?.verifiedAt).toBeNull();
  });

  it("backfills 6 verification groups idempotently on pre-PBI-005 databases", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-pbi005-mig-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "pre-pbi005.sqlite");

    const conn = await createSqliteConnection(dbPath, 5000);
    await applyAuthMigrations(conn.client);
    await applySourceMigrations(conn.client);

    // Simulate a pre-PBI-005 database with properties table (no property_verifications yet)
    await conn.client.execute(`
      CREATE TABLE property_type_configs (
        code TEXT PRIMARY KEY, category_group TEXT NOT NULL, display_name TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
      )
    `);
    await conn.client.execute(`
      INSERT INTO property_type_configs (code, category_group, display_name, is_default, is_active, sort_order, created_at)
      VALUES ('TOWNHOUSE', 'RESIDENTIAL', 'Nhà phố', 1, 1, 1, '2026-01-01T00:00:00.000Z')
    `);
    await conn.client.execute(`
      CREATE TABLE properties (
        id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
        transaction_type TEXT NOT NULL DEFAULT 'SALE',
        property_type_code TEXT NOT NULL REFERENCES property_type_configs(code),
        price_vnd INTEGER, area_sqm REAL,
        availability_status TEXT NOT NULL DEFAULT 'NEWLY_COLLECTED',
        verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
        source_id TEXT REFERENCES property_sources(id),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
      )
    `);
    const existingPropId = "99999999-9999-4999-8999-999999999999";
    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, created_at, updated_at)
            VALUES (?, 'BDS-0001', 'Legacy Pre-PBI005 Property', 'SALE', 'TOWNHOUSE', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      args: [existingPropId],
    });

    // Run PBI-005 migration twice
    await applyPropertyMigrations(conn.client);
    await applyPropertyMigrations(conn.client);

    const rows = await conn.db
      .select()
      .from(propertyVerifications)
      .where(eq(propertyVerifications.propertyId, existingPropId));
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.status === "UNVERIFIED")).toBe(true);

    conn.close();
  });
});

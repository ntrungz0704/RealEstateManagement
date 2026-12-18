import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import { createSqliteConnection } from "../src/core/db/sqlite.js";
import {
  applyAuthMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../src/core/db/migrate.js";
import { applyDuplicateMigrations } from "../src/modules/duplicate/duplicate.migrations.js";
import { evaluatePair } from "../src/modules/duplicate/duplicate.matcher.js";
import {
  DuplicateError,
  DuplicateService,
} from "../src/modules/duplicate/duplicate.service.js";
import { duplicateMergeHistory } from "../src/modules/duplicate/duplicate.schema.js";
import {
  properties,
  propertyHistory,
  propertyLocations,
  propertySources,
  sourceRecords,
} from "../src/core/db/schema.js";
import { eq } from "drizzle-orm";

const BASE = {
  transactionType: "SALE",
  propertyTypeCode: "TOWNHOUSE",
  province: "TP.HCM",
  district: "Quận 7",
  ward: "Tân Phong",
  addressLine: "123 Nguyễn Thị Thập",
  areaSqm: 100,
  areaMeasurementType: "FLOOR",
  priceVnd: 12_500_000_000,
  title: "Nhà phố 123 Nguyễn Thị Thập",
  externalUrl: null,
};

describe("PBI-010 Duplicate Matching Policy (TQ-01)", () => {
  it("approves HIGH when all 14 mandatory gates pass", () => {
    const res = evaluatePair(BASE, {
      ...BASE,
      externalUrl: "https://a.test/1",
    });
    expect(res.level).toBe("HIGH");
    expect(res.decision).toBe("DUPLICATE");
    expect(res.score).toBeGreaterThanOrEqual(80);
  });

  it("rejects HIGH for unsupported structured province", () => {
    const res = evaluatePair(
      { ...BASE, province: "Tỉnh XYZ" },
      { ...BASE, province: "Tỉnh XYZ" },
    );
    expect(res.level).toBe("MEDIUM");
    expect(res.decision).toBe("POSSIBLE_DUPLICATE");
  });

  it("rejects HIGH for missing province", () => {
    const res = evaluatePair({ ...BASE, province: null }, BASE);
    expect(res.level).toBe("MEDIUM");
    expect(res.decision).toBe("POSSIBLE_DUPLICATE");
  });

  it("rejects HIGH and forces LOW on structured vs embedded province conflict", () => {
    const res = evaluatePair(
      { ...BASE, addressLine: "123 Nguyễn Thị Thập, Hà Nội" },
      BASE,
    );
    expect(res.level).toBe("LOW");
    expect(res.decision).toBe("NOT_DUPLICATE");
  });

  it("rejects HIGH for incompatible areaMeasurementType", () => {
    const res = evaluatePair(
      { ...BASE, areaMeasurementType: "LAND" },
      { ...BASE, areaMeasurementType: "FLOOR" },
    );
    expect(res.level).toBe("MEDIUM");
    expect(res.decision).toBe("POSSIBLE_DUPLICATE");
  });

  it("rejects HIGH for ambiguous floor on APARTMENT", () => {
    const res = evaluatePair(
      { ...BASE, propertyTypeCode: "APARTMENT", title: "Sunrise City Lầu 5" },
      { ...BASE, propertyTypeCode: "APARTMENT", title: "Sunrise City Lầu 18" },
    );
    expect(res.level).toBe("MEDIUM");
    expect(res.decision).toBe("POSSIBLE_DUPLICATE");
  });

  it("never authorizes HIGH from exact_url alone", () => {
    const res = evaluatePair(
      {
        ...BASE,
        externalUrl: "https://site.test/p/1",
        addressLine: null,
        areaSqm: null,
      },
      {
        ...BASE,
        externalUrl: "https://site.test/p/1",
        addressLine: null,
        areaSqm: null,
      },
    );
    expect(res.level).toBe("MEDIUM");
  });
});

describe("PBI-010 Duplicate Merge & Undo Merge Integrity", () => {
  let dbConn: Awaited<ReturnType<typeof createSqliteConnection>>;
  let service: DuplicateService;

  beforeEach(async () => {
    dbConn = await createSqliteConnection(":memory:");
    await applyAuthMigrations(dbConn.client);
    await applySourceMigrations(dbConn.client);
    await applyPropertyMigrations(dbConn.client);
    await applyDuplicateMigrations(dbConn.client);
    service = new DuplicateService(dbConn.db);
  });

  afterEach(() => {
    dbConn.client.close();
  });

  it("merges duplicate, preserves source_records, protects VERIFIED fields, logs history, and supports Undo Merge", async () => {
    const now = new Date().toISOString();
    const srcProfileId = randomUUID();
    await dbConn.db.insert(propertySources).values({
      id: srcProfileId,
      name: "Nguồn Test",
      normalizedName: "nguon test",
      sourceType: "MANUAL",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    const targetId = randomUUID();
    const sourcePropId = randomUUID();
    await dbConn.db.insert(properties).values([
      {
        id: targetId,
        code: "BDS-0001",
        title: "Nhà phố 123 Nguyễn Thị Thập",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        province: undefined,
        areaSqm: 100,
        priceVnd: 12_500_000_000,
        availabilityStatus: "AVAILABLE",
        verificationStatus: "VERIFIED",
        notes: "Verified notes",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: sourcePropId,
        code: "BDS-0002",
        title: "Nhà phố 123 Nguyễn Thị Thập (Trùng)",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        areaSqm: 100,
        priceVnd: 12_500_000_000,
        availabilityStatus: "NEWLY_COLLECTED",
        verificationStatus: "UNVERIFIED",
        notes: "Unverified notes",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await dbConn.db.insert(propertyLocations).values([
      {
        id: randomUUID(),
        propertyId: targetId,
        province: "TP.HCM",
        district: "Quận 7",
        ward: "Tân Phong",
        fullAddress: "123 Nguyễn Thị Thập, P. Tân Phong, Quận 7, TP.HCM",
      },
      {
        id: randomUUID(),
        propertyId: sourcePropId,
        province: "TP.HCM",
        district: "Quận 7",
        ward: "Tân Phong",
        fullAddress: "123 Nguyễn Thị Thập, P. Tân Phong, Quận 7, TP.HCM",
      },
    ]);

    const targetSrId = randomUUID();
    const srId = randomUUID();
    await dbConn.db.insert(sourceRecords).values([
      {
        id: targetSrId,
        sourceId: srcProfileId,
        propertyId: targetId,
        status: "IMPORTED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srId,
        sourceId: srcProfileId,
        propertyId: sourcePropId,
        status: "IMPORTED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const cand = await service.createCandidate({
      sourcePropertyId: sourcePropId,
      targetPropertyId: targetId,
      score: 75,
      tier: "MEDIUM",
      signals: ["exact_address", "same_district"],
      reason: "Test candidate",
    });

    const merged = await service.mergeDuplicate({
      candidateId: cand.id,
      sourcePropertyId: sourcePropId,
      targetPropertyId: targetId,
    });
    expect(merged.status).toBe("MERGED");

    // Verified target notes must NOT be overwritten
    const [targetAfterMerge] = await dbConn.db
      .select()
      .from(properties)
      .where(eq(properties.id, targetId));
    expect(targetAfterMerge.notes).toBe("Verified notes");

    // Source property is soft-deleted, source_record reassigned to target
    const [sourceAfterMerge] = await dbConn.db
      .select()
      .from(properties)
      .where(eq(properties.id, sourcePropId));
    expect(sourceAfterMerge.deletedAt).not.toBeNull();
    const [srAfterMerge] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srId));
    expect(srAfterMerge.propertyId).toBe(targetId);

    // Repeated merge must fail with 409
    await expect(
      service.mergeDuplicate({
        candidateId: cand.id,
        sourcePropertyId: sourcePropId,
        targetPropertyId: targetId,
      }),
    ).rejects.toBeInstanceOf(DuplicateError);

    // Undo merge restores source property and source_record
    const undone = await service.undoMerge(merged.id, "Nhầm lẫn");
    expect(undone.status).toBe("UNDONE");

    const [sourceAfterUndo] = await dbConn.db
      .select()
      .from(properties)
      .where(eq(properties.id, sourcePropId));
    expect(sourceAfterUndo.deletedAt).toBeNull();
    const [srAfterUndo] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srId));
    expect(srAfterUndo.propertyId).toBe(sourcePropId);

    // Pre-existing target source_record must remain on targetId
    const [targetSrAfterUndo] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, targetSrId));
    expect(targetSrAfterUndo.propertyId).toBe(targetId);

    // Repeated undo must fail with 409
    await expect(service.undoMerge(merged.id, "Again")).rejects.toBeInstanceOf(
      DuplicateError,
    );

    // Property history has both MERGED and UNDONE entries
    const history = await dbConn.db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, targetId));
    expect(history.some((h) => h.fieldName === "duplicate_merge")).toBe(true);
    expect(history.some((h) => h.fieldName === "duplicate_undo_merge")).toBe(
      true,
    );
  });

  it("restores exact original status (LINKED, AUTO_MERGED, IMPORTED, PENDING_REVIEW) for multiple SourceRecords", async () => {
    const now = new Date().toISOString();
    const srcProfileId = randomUUID();
    await dbConn.db.insert(propertySources).values({
      id: srcProfileId,
      name: "Nguồn Multi",
      normalizedName: "nguon multi",
      sourceType: "MANUAL",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    const targetId = randomUUID();
    const sourcePropId = randomUUID();
    await dbConn.db.insert(properties).values([
      {
        id: targetId,
        code: "BDS-0101",
        title: "Nhà phố 10 Nguyễn Thị Thập",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        areaSqm: 100,
        priceVnd: 10_000_000_000,
        availabilityStatus: "AVAILABLE",
        verificationStatus: "UNVERIFIED",
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: sourcePropId,
        code: "BDS-0102",
        title: "Nhà phố 10 Nguyễn Thị Thập (Trùng)",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        areaSqm: 100,
        priceVnd: 10_000_000_000,
        availabilityStatus: "NEWLY_COLLECTED",
        verificationStatus: "UNVERIFIED",
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await dbConn.db.insert(propertyLocations).values([
      {
        id: randomUUID(),
        propertyId: targetId,
        province: "TP.HCM",
        district: "Quận 7",
        fullAddress: "10 Nguyễn Thị Thập",
      },
      {
        id: randomUUID(),
        propertyId: sourcePropId,
        province: "TP.HCM",
        district: "Quận 7",
        fullAddress: "10 Nguyễn Thị Thập",
      },
    ]);

    const srLinked = randomUUID();
    const srAuto = randomUUID();
    const srImported = randomUUID();
    const srPending = randomUUID();
    const srUnrelated = randomUUID();
    await dbConn.db.insert(sourceRecords).values([
      {
        id: srLinked,
        sourceId: srcProfileId,
        propertyId: sourcePropId,
        status: "LINKED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srAuto,
        sourceId: srcProfileId,
        propertyId: sourcePropId,
        status: "AUTO_MERGED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srImported,
        sourceId: srcProfileId,
        propertyId: sourcePropId,
        status: "IMPORTED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srPending,
        sourceId: srcProfileId,
        propertyId: sourcePropId,
        status: "PENDING_REVIEW",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srUnrelated,
        sourceId: srcProfileId,
        propertyId: targetId,
        status: "IMPORTED",
        rawPayload: "{}",
        normalizedPayload: "{}",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const merged = await service.mergeDuplicate({
      sourcePropertyId: sourcePropId,
      targetPropertyId: targetId,
    });
    await service.undoMerge(merged.id, "Undo multi");

    const [r1] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srLinked));
    const [r2] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srAuto));
    const [r3] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srImported));
    const [r4] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srPending));
    const [r5] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srUnrelated));
    expect(r1.status).toBe("LINKED");
    expect(r1.propertyId).toBe(sourcePropId);
    expect(r2.status).toBe("AUTO_MERGED");
    expect(r2.propertyId).toBe(sourcePropId);
    expect(r3.status).toBe("IMPORTED");
    expect(r3.propertyId).toBe(sourcePropId);
    expect(r4.status).toBe("PENDING_REVIEW");
    expect(r4.propertyId).toBe(sourcePropId);
    expect(r5.status).toBe("IMPORTED");
    expect(r5.propertyId).toBe(targetId);
  });

  it("rejects legacy merge history without reassignedSourceRecordsJson with 409 and rolls back atomically", async () => {
    const now = new Date().toISOString();
    const srcProfileId = randomUUID();
    await dbConn.db.insert(propertySources).values({
      id: srcProfileId,
      name: "Nguồn Legacy",
      normalizedName: "nguon legacy",
      sourceType: "MANUAL",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    const targetId = randomUUID();
    const sourcePropId = randomUUID();
    await dbConn.db.insert(properties).values([
      {
        id: targetId,
        code: "BDS-0201",
        title: "Nhà phố Legacy Target",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "AVAILABLE",
        verificationStatus: "UNVERIFIED",
        notes: "Merged note",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: sourcePropId,
        code: "BDS-0202",
        title: "Nhà phố Legacy Source",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        availabilityStatus: "NEWLY_COLLECTED",
        verificationStatus: "UNVERIFIED",
        notes: "Merged note",
        deletedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const srId = randomUUID();
    await dbConn.db.insert(sourceRecords).values({
      id: srId,
      sourceId: srcProfileId,
      propertyId: targetId,
      status: "IMPORTED",
      rawPayload: "{}",
      normalizedPayload: "{}",
      createdAt: now,
      updatedAt: now,
    });

    const mergeId = randomUUID();
    await dbConn.db.insert(duplicateMergeHistory).values({
      id: mergeId,
      sourcePropertyId: sourcePropId,
      targetPropertyId: targetId,
      previousTargetSnapshotJson: "{}",
      reassignedSourceRecordIdsJson: JSON.stringify([srId]),
      reassignedSourceRecordsJson: null,
      mergeOwnedMutationsJson: JSON.stringify([
        { field: "notes", oldValue: "", newValue: "Merged note" },
      ]),
      status: "MERGED",
      mergedAt: now,
      createdAt: now,
    });

    await expect(service.undoMerge(mergeId, "Legacy")).rejects.toMatchObject({
      code: "LEGACY_MERGE_UNDO_UNSUPPORTED",
      statusCode: 409,
    });

    const [sourceAfter] = await dbConn.db
      .select()
      .from(properties)
      .where(eq(properties.id, sourcePropId));
    const [targetAfter] = await dbConn.db
      .select()
      .from(properties)
      .where(eq(properties.id, targetId));
    const [srAfter] = await dbConn.db
      .select()
      .from(sourceRecords)
      .where(eq(sourceRecords.id, srId));
    const [mergeAfter] = await dbConn.db
      .select()
      .from(duplicateMergeHistory)
      .where(eq(duplicateMergeHistory.id, mergeId));
    const histAfter = await dbConn.db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, targetId));

    expect(sourceAfter.deletedAt).toBe(now);
    expect(targetAfter.notes).toBe("Merged note");
    expect(srAfter.propertyId).toBe(targetId);
    expect(srAfter.status).toBe("IMPORTED");
    expect(mergeAfter.status).toBe("MERGED");
    expect(histAfter).toHaveLength(0);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-004 Property CRUD, Dynamic Types & Custom Fields", () => {
  let built: BuiltApp | undefined;

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  async function setupApp() {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
    });
    built = await buildApp({ env, logger: false });
    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    return {
      app: built.app,
      cookie: extractCookie(setupRes.headers["set-cookie"]),
    };
  }

  it("exposes all 12 configured property types", async () => {
    const { app, cookie } = await setupApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/property-types",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(12);
  });

  it("creates, lists, updates, soft-deletes properties with BDS-* code, unitPricePerSqm, independent statuses, and custom fields", async () => {
    const { app, cookie } = await setupApp();

    // Create a source first
    const srcRes = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Nguồn Quận 7" },
    });
    expect(srcRes.statusCode).toBe(201);
    const sourceId = srcRes.json().data.id;

    // Create property
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố 4 tầng Phú Mỹ Hưng",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 7800000000,
        areaSqm: 100,
        sourceId,
        customFields: [
          { fieldKey: "bedrooms", fieldValue: "4" },
          { fieldKey: "direction", fieldValue: "Đông Nam" },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const prop = createRes.json().data;
    expect(prop.code).toBe("BDS-0001");
    expect(prop.unitPricePerSqm).toBe(78000000);
    expect(prop.availabilityStatus).toBe("NEWLY_COLLECTED");
    expect(prop.verificationStatus).toBe("UNVERIFIED");
    expect(prop.customFields).toHaveLength(2);

    // Update AvailabilityStatus independently -> VerificationStatus stays UNVERIFIED
    const patchAvail = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${prop.id}`,
      headers: { cookie },
      payload: { availabilityStatus: "FOR_SALE" },
    });
    expect(patchAvail.statusCode).toBe(200);
    expect(patchAvail.json().data.availabilityStatus).toBe("FOR_SALE");
    expect(patchAvail.json().data.verificationStatus).toBe("UNVERIFIED");

    // Update VerificationStatus independently -> AvailabilityStatus stays FOR_SALE
    const patchVerif = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${prop.id}`,
      headers: { cookie },
      payload: { verificationStatus: "VERIFIED" },
    });
    expect(patchVerif.statusCode).toBe(200);
    expect(patchVerif.json().data.availabilityStatus).toBe("FOR_SALE");
    expect(patchVerif.json().data.verificationStatus).toBe("VERIFIED");

    // List
    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/properties",
      headers: { cookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.items).toHaveLength(1);

    // Soft delete
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${prop.id}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);

    const getDeleted = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${prop.id}`,
      headers: { cookie },
    });
    expect(getDeleted.statusCode).toBe(404);
  });

  it("rejects unknown property type, unknown custom field, and invalid custom field values", async () => {
    const { app, cookie } = await setupApp();

    const badType = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Test BĐS",
        transactionType: "SALE",
        propertyTypeCode: "UNKNOWN_TYPE",
      },
    });
    expect(badType.statusCode).toBe(400);

    const badField = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Test BĐS",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        customFields: [{ fieldKey: "non_existent", fieldValue: "123" }],
      },
    });
    expect(badField.statusCode).toBe(400);

    const badNumber = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Test BĐS",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        customFields: [{ fieldKey: "bedrooms", fieldValue: "not-a-number" }],
      },
    });
    expect(badNumber.statusCode).toBe(400);
  });

  it("DEF-03: generates unique BDS-* codes under concurrent property creation", async () => {
    const { app, cookie } = await setupApp();

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        app.inject({
          method: "POST",
          url: "/api/v1/properties",
          headers: { cookie },
          payload: {
            title: `Concurrent Property ${i + 1}`,
            transactionType: "SALE",
            propertyTypeCode: "TOWNHOUSE",
          },
        }),
      ),
    );

    for (const res of results) {
      expect(res.statusCode).toBe(201);
    }

    const codes = results.map((r) => r.json().data.code as string);
    expect(new Set(codes).size).toBe(6);
    for (const code of codes) {
      expect(code).toMatch(/^BDS-\d{4}$/);
    }

    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/properties",
      headers: { cookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.items).toHaveLength(6);
  });

  it("DEF-04 & DEF-01: handles custom field compatibility on type change and rolls back on invalid field", async () => {
    const { app, cookie } = await setupApp();

    // TOWNHOUSE has bedrooms, bathrooms, floors, direction, legal_status, frontage_m
    // APARTMENT has bedrooms, bathrooms, floor_number, block_tower
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Căn hộ/Nhà phố test",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        customFields: [
          { fieldKey: "bedrooms", fieldValue: "3" },
          { fieldKey: "frontage_m", fieldValue: "5" },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const propId = createRes.json().data.id;

    // 1. Type unchanged + customFields omitted -> preserve
    const p1 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: { title: "Updated Title" },
    });
    expect(p1.statusCode).toBe(200);
    expect(p1.json().data.customFields).toHaveLength(2);

    // 2 & 3. Type changed to APARTMENT + customFields omitted -> keep bedrooms, drop frontage_m
    const p2 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: { propertyTypeCode: "APARTMENT" },
    });
    expect(p2.statusCode).toBe(200);
    const keys2 = p2
      .json()
      .data.customFields.map((f: { fieldKey: string }) => f.fieldKey);
    expect(keys2).toEqual(["bedrooms"]);

    // 4. Type changed + explicit customFields -> validate and replace
    const p3 = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: {
        propertyTypeCode: "OFFICE",
        customFields: [{ fieldKey: "floor_number", fieldValue: "10" }],
      },
    });
    expect(p3.statusCode).toBe(200);
    expect(
      p3.json().data.customFields.map((f: { fieldKey: string }) => f.fieldKey),
    ).toEqual(["floor_number"]);

    // 5. Invalid custom field value -> entire update rolls back (title & type remain unchanged)
    const pFail = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: {
        title: "Should Rollback",
        propertyTypeCode: "TOWNHOUSE",
        customFields: [{ fieldKey: "bedrooms", fieldValue: "invalid-num" }],
      },
    });
    expect(pFail.statusCode).toBe(400);

    const check = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
    });
    expect(check.json().data.title).toBe("Updated Title");
    expect(check.json().data.propertyTypeCode).toBe("OFFICE");
    expect(check.json().data.customFields).toHaveLength(1);
  });
});

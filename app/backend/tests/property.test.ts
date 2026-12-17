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
});

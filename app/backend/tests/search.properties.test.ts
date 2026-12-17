import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-007 Advanced Search & Filter", () => {
  let built: BuiltApp | undefined;

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  async function seedProperties() {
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
    const cookie = extractCookie(setupRes.headers["set-cookie"]);
    const app = built.app;

    const srcRes = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Nguồn Phú Mỹ Hưng" },
    });
    const sourceId = srcRes.json().data.id as string;

    const p1 = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố Quận 7 mặt tiền",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 7500000000,
        areaSqm: 100,
        availabilityStatus: "FOR_SALE",
        verificationStatus: "VERIFIED",
        sourceId,
        location: {
          province: "TP.HCM",
          district: "Quận 7",
          fullAddress: "123 Nguyễn Thị Thập, Quận 7",
        },
      },
    });
    const p2 = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Căn hộ Thảo Điền cho thuê",
        transactionType: "RENT",
        propertyTypeCode: "APARTMENT",
        priceVnd: 25000000,
        areaSqm: 75,
        availabilityStatus: "FOR_RENT",
        verificationStatus: "UNVERIFIED",
        location: {
          province: "TP.HCM",
          district: "Quận 2",
          fullAddress: "45 Xuân Thủy, Quận 2",
        },
      },
    });
    const p3 = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Biệt thự Quận 7 ven sông",
        transactionType: "SALE",
        propertyTypeCode: "VILLA",
        priceVnd: 15000000000,
        areaSqm: 250,
        availabilityStatus: "ON_HOLD",
        verificationStatus: "IN_PROGRESS",
        location: {
          province: "TP.HCM",
          district: "Quận 7",
          fullAddress: "88 Trần Văn Trà, Quận 7",
        },
      },
    });

    return {
      app,
      cookie,
      sourceId,
      ids: [p1.json().data.id, p2.json().data.id, p3.json().data.id],
    };
  }

  it("filters by keyword (title, code, address), transactionType, propertyTypeCode, location, price/area ranges, statuses, and sourceId", async () => {
    const { app, cookie, sourceId } = await seedProperties();

    // Keyword by district/address
    const kwRes = await app.inject({
      method: "GET",
      url: `/api/v1/properties?keyword=${encodeURIComponent("Xuân Thủy")}`,
      headers: { cookie },
    });
    expect(kwRes.statusCode).toBe(200);
    expect(kwRes.json().data.pagination.total).toBe(1);
    expect(kwRes.json().data.items[0].title).toContain("Thảo Điền");

    // Combined SALE + district + price range + availability + verification + sourceId
    const combinedRes = await app.inject({
      method: "GET",
      url: `/api/v1/properties?transactionType=SALE&district=${encodeURIComponent("Quận 7")}&minPrice=7000000000&maxPrice=8000000000&availabilityStatus=FOR_SALE&verificationStatus=VERIFIED&sourceId=${sourceId}`,
      headers: { cookie },
    });
    expect(combinedRes.statusCode).toBe(200);
    expect(combinedRes.json().data.pagination.total).toBe(1);
    expect(combinedRes.json().data.items[0].code).toBe("BDS-0001");

    // Area range
    const areaRes = await app.inject({
      method: "GET",
      url: "/api/v1/properties?minArea=200&maxArea=300",
      headers: { cookie },
    });
    expect(areaRes.statusCode).toBe(200);
    expect(areaRes.json().data.pagination.total).toBe(1);
    expect(areaRes.json().data.items[0].propertyTypeCode).toBe("VILLA");
  });

  it("supports sorting and deterministic pagination", async () => {
    const { app, cookie } = await seedProperties();

    const ascPrice = await app.inject({
      method: "GET",
      url: "/api/v1/properties?sortBy=priceVnd&sortOrder=asc&page=1&pageSize=2",
      headers: { cookie },
    });
    expect(ascPrice.statusCode).toBe(200);
    expect(ascPrice.json().data.pagination.total).toBe(3);
    expect(ascPrice.json().data.items).toHaveLength(2);
    expect(ascPrice.json().data.items[0].priceVnd).toBe(25000000);
    expect(ascPrice.json().data.items[1].priceVnd).toBe(7500000000);

    const page2 = await app.inject({
      method: "GET",
      url: "/api/v1/properties?sortBy=priceVnd&sortOrder=asc&page=2&pageSize=2",
      headers: { cookie },
    });
    expect(page2.statusCode).toBe(200);
    expect(page2.json().data.items).toHaveLength(1);
    expect(page2.json().data.items[0].priceVnd).toBe(15000000000);
  });

  it("rejects invalid ranges, invalid sort fields, invalid enums, and handles SQL injection safely", async () => {
    const { app, cookie } = await seedProperties();

    const badPriceRange = await app.inject({
      method: "GET",
      url: "/api/v1/properties?minPrice=10000000000&maxPrice=5000000000",
      headers: { cookie },
    });
    expect(badPriceRange.statusCode).toBe(400);

    const badAreaRange = await app.inject({
      method: "GET",
      url: "/api/v1/properties?minArea=200&maxArea=100",
      headers: { cookie },
    });
    expect(badAreaRange.statusCode).toBe(400);

    const badSort = await app.inject({
      method: "GET",
      url: "/api/v1/properties?sortBy=DROP_TABLE",
      headers: { cookie },
    });
    expect(badSort.statusCode).toBe(400);

    const badEnum = await app.inject({
      method: "GET",
      url: "/api/v1/properties?transactionType=INVALID",
      headers: { cookie },
    });
    expect(badEnum.statusCode).toBe(400);

    const sqli = await app.inject({
      method: "GET",
      url: `/api/v1/properties?keyword=${encodeURIComponent("'; DROP TABLE properties; --")}`,
      headers: { cookie },
    });
    expect(sqli.statusCode).toBe(200);
    expect(sqli.json().data.pagination.total).toBe(0);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { parseNaturalLanguageQuery } from "../src/modules/property/naturalLanguageSearch.parser.js";
import { DEFAULT_PROPERTY_TYPES } from "../src/modules/property/propertyTypeConfig.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

const TYPE_OPTIONS = DEFAULT_PROPERTY_TYPES.map((t) => ({
  code: t.code,
  displayName: t.displayName,
}));

describe("PBI-008 Local Vietnamese Rule-based Parser (Unit Tests)", () => {
  it("parses 'nhà phố quận 7 dưới 8 tỷ đã xác minh' accurately", () => {
    const res = parseNaturalLanguageQuery(
      "nhà phố quận 7 dưới 8 tỷ đã xác minh",
      TYPE_OPTIONS,
    );
    expect(res.status).toBe("STRUCTURED");
    expect(res.filters).toEqual({
      propertyTypeCode: "TOWNHOUSE",
      district: "Quận 7",
      maxPrice: 8_000_000_000,
      verificationStatus: "VERIFIED",
    });
    expect(res.unrecognizedTerms).toHaveLength(0);
  });

  it("parses SALE/RENT, price ranges, decimals, and area expressions", () => {
    const r1 = parseNaturalLanguageQuery("bán căn hộ dưới 5 tỷ", TYPE_OPTIONS);
    expect(r1.filters).toEqual({
      transactionType: "SALE",
      propertyTypeCode: "APARTMENT",
      maxPrice: 5_000_000_000,
    });

    const r2 = parseNaturalLanguageQuery(
      "cho thuê nhà phố quận 1",
      TYPE_OPTIONS,
    );
    expect(r2.filters).toEqual({
      transactionType: "RENT",
      propertyTypeCode: "TOWNHOUSE",
      district: "Quận 1",
    });

    const r3 = parseNaturalLanguageQuery("nhà từ 3 đến 8 tỷ", TYPE_OPTIONS);
    expect(r3.filters).toEqual({
      minPrice: 3_000_000_000,
      maxPrice: 8_000_000_000,
    });

    const r4 = parseNaturalLanguageQuery("đất nền trên 100m2", TYPE_OPTIONS);
    expect(r4.filters).toEqual({
      propertyTypeCode: "RESIDENTIAL_LAND",
      minArea: 100,
    });

    const r5 = parseNaturalLanguageQuery(
      "nhà dưới 100 mét vuông",
      TYPE_OPTIONS,
    );
    expect(r5.filters).toEqual({ maxArea: 100 });

    const r6 = parseNaturalLanguageQuery("nhà giá 1,5 tỷ", TYPE_OPTIONS);
    expect(r6.filters).toEqual({ maxPrice: 1_500_000_000 });

    const r7 = parseNaturalLanguageQuery("nhà giá 500 triệu", TYPE_OPTIONS);
    expect(r7.filters).toEqual({ maxPrice: 500_000_000 });
  });

  it("handles uppercase, unaccented Vietnamese, partial recognition, and unsupported bedrooms", () => {
    const upper = parseNaturalLanguageQuery(
      "NHÀ PHỐ QUẬN 7 DƯỚI 8 TỶ",
      TYPE_OPTIONS,
    );
    expect(upper.filters).toEqual({
      propertyTypeCode: "TOWNHOUSE",
      district: "Quận 7",
      maxPrice: 8_000_000_000,
    });

    const noAccent = parseNaturalLanguageQuery(
      "Nha pho quan 7 duoi 8 ty",
      TYPE_OPTIONS,
    );
    expect(noAccent.filters).toEqual({
      propertyTypeCode: "TOWNHOUSE",
      district: "Quận 7",
      maxPrice: 8_000_000_000,
    });

    const bedrooms = parseNaturalLanguageQuery(
      "căn hộ 3 phòng ngủ quận 7",
      TYPE_OPTIONS,
    );
    expect(bedrooms.status).toBe("PARTIAL");
    expect(bedrooms.filters).toEqual({
      propertyTypeCode: "APARTMENT",
      district: "Quận 7",
    });
    expect(bedrooms.warnings.length).toBeGreaterThan(0);
  });

  it("detects conflicting/ambiguous criteria and falls back when no structured criteria match", () => {
    const conflictTx = parseNaturalLanguageQuery(
      "mua và cho thuê căn hộ",
      TYPE_OPTIONS,
    );
    expect(conflictTx.status).toBe("AMBIGUOUS");
    expect(conflictTx.filters.transactionType).toBeUndefined();

    const conflictPrice = parseNaturalLanguageQuery(
      "nhà từ 8 đến 3 tỷ",
      TYPE_OPTIONS,
    );
    expect(conflictPrice.status).toBe("AMBIGUOUS");
    expect(conflictPrice.filters.minPrice).toBeUndefined();

    const fallback = parseNaturalLanguageQuery(
      "view sông công viên yên tĩnh",
      TYPE_OPTIONS,
    );
    expect(fallback.status).toBe("FALLBACK");
    expect(fallback.ftsQuery).toBe("view sông công viên yên tĩnh");
  });

  it("DEF-01 A: parses area at different positions in the query", () => {
    const r1 = parseNaturalLanguageQuery("nhà dưới 100m2 quận 7", TYPE_OPTIONS);
    expect(r1.status).toBe("STRUCTURED");
    expect(r1.filters).toEqual({ maxArea: 100, district: "Quận 7" });

    const r2 = parseNaturalLanguageQuery("nhà quận 7 dưới 100m2", TYPE_OPTIONS);
    expect(r2.status).toBe("STRUCTURED");
    expect(r2.filters).toEqual({ district: "Quận 7", maxArea: 100 });

    const r3 = parseNaturalLanguageQuery(
      "nhà từ 50m2 đến 100m2 tại quận 7",
      TYPE_OPTIONS,
    );
    expect(r3.status).toBe("STRUCTURED");
    expect(r3.filters).toEqual({
      minArea: 50,
      maxArea: 100,
      district: "Quận 7",
    });

    const r4 = parseNaturalLanguageQuery(
      "nhà phố quận 7 diện tích trên 75 m² đã xác minh",
      TYPE_OPTIONS,
    );
    expect(r4.status).toBe("STRUCTURED");
    expect(r4.filters).toEqual({
      propertyTypeCode: "TOWNHOUSE",
      district: "Quận 7",
      minArea: 75,
      verificationStatus: "VERIFIED",
    });
  });

  it("DEF-01 B & C: parses all area unit variants and decimal formats", () => {
    expect(
      parseNaturalLanguageQuery("nhà dưới 100m2", TYPE_OPTIONS).filters,
    ).toEqual({
      maxArea: 100,
    });
    expect(
      parseNaturalLanguageQuery("nhà trên 100 m²", TYPE_OPTIONS).filters,
    ).toEqual({
      minArea: 100,
    });
    expect(
      parseNaturalLanguageQuery("nhà dưới 100 mét vuông", TYPE_OPTIONS).filters,
    ).toEqual({ maxArea: 100 });
    expect(
      parseNaturalLanguageQuery("nhà trên 100 met vuong", TYPE_OPTIONS).filters,
    ).toEqual({ minArea: 100 });

    expect(
      parseNaturalLanguageQuery("nhà dưới 85,5m2", TYPE_OPTIONS).filters,
    ).toEqual({
      maxArea: 85.5,
    });
    expect(
      parseNaturalLanguageQuery("nhà trên 60.5 m²", TYPE_OPTIONS).filters,
    ).toEqual({
      minArea: 60.5,
    });
    expect(
      parseNaturalLanguageQuery("nhà từ 50,5m2 đến 100,5m2", TYPE_OPTIONS)
        .filters,
    ).toEqual({ minArea: 50.5, maxArea: 100.5 });
  });

  it("DEF-01 D: rejects invalid, zero, or conflicting area ranges without inventing filters", () => {
    const conflictArea = parseNaturalLanguageQuery(
      "nhà từ 100m2 đến 50m2",
      TYPE_OPTIONS,
    );
    expect(conflictArea.status).toBe("AMBIGUOUS");
    expect(conflictArea.filters.minArea).toBeUndefined();
    expect(conflictArea.filters.maxArea).toBeUndefined();

    const zeroArea = parseNaturalLanguageQuery("nhà dưới 0m2", TYPE_OPTIONS);
    expect(zeroArea.filters.maxArea).toBeUndefined();

    const missingUnit = parseNaturalLanguageQuery("nhà dưới 100", TYPE_OPTIONS);
    expect(missingUnit.filters.maxArea).toBeUndefined();
    expect(missingUnit.filters.maxPrice).toBeUndefined();
  });
});

describe("PBI-008 Parse API & SQLite FTS5 Fallback Integration", () => {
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

  it("requires authentication and validates POST /api/v1/properties/search/parse", async () => {
    const { app, cookie } = await setupApp();

    const unauth = await app.inject({
      method: "POST",
      url: "/api/v1/properties/search/parse",
      payload: { query: "nhà phố quận 7" },
    });
    expect(unauth.statusCode).toBe(401);

    const empty = await app.inject({
      method: "POST",
      url: "/api/v1/properties/search/parse",
      headers: { cookie },
      payload: { query: "   " },
    });
    expect(empty.statusCode).toBe(400);

    const ok = await app.inject({
      method: "POST",
      url: "/api/v1/properties/search/parse",
      headers: { cookie },
      payload: { query: "nhà phố quận 7 dưới 8 tỷ đã xác minh" },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().data.status).toBe("STRUCTURED");
    expect(ok.json().data.filters.propertyTypeCode).toBe("TOWNHOUSE");
  });

  it("executes safe SQLite FTS5 fallback search on real properties and handles special characters", async () => {
    const { app, cookie } = await setupApp();

    await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Biệt thự sân vườn ven sông",
        transactionType: "SALE",
        propertyTypeCode: "VILLA",
        notes: "Không gian yên tĩnh gần công viên",
      },
    });

    await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố trung tâm",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
      },
    });

    const ftsRes = await app.inject({
      method: "GET",
      url: `/api/v1/properties?ftsQuery=${encodeURIComponent("ven sông yên tĩnh")}`,
      headers: { cookie },
    });
    expect(ftsRes.statusCode).toBe(200);
    expect(ftsRes.json().data.pagination.total).toBe(1);
    expect(ftsRes.json().data.items[0].title).toContain("ven sông");

    // Malformed / special FTS5 operators do not crash
    const specialRes = await app.inject({
      method: "GET",
      url: `/api/v1/properties?ftsQuery=${encodeURIComponent('*** OR AND "unclosed')}`,
      headers: { cookie },
    });
    expect(specialRes.statusCode).toBe(200);
    expect(specialRes.json().data.pagination.total).toBe(0);
  });

  it("Area range validation: rejects zero bounds and reversed ranges, accepts valid range", () => {
    const invalidCases = [
      "nhà từ 0m2 đến 100m2",
      "nhà từ 50m2 đến 0m2",
      "nhà từ 0m2 đến 0m2",
      "nhà từ 100m2 đến 50m2",
    ];

    for (const q of invalidCases) {
      const res = parseNaturalLanguageQuery(q, TYPE_OPTIONS);
      expect(res.filters.minArea).toBeUndefined();
      expect(res.filters.maxArea).toBeUndefined();
      expect(res.status).toBe("AMBIGUOUS");
      expect(res.warnings.length).toBeGreaterThan(0);
    }

    const valid = parseNaturalLanguageQuery(
      "nhà từ 50m2 đến 100m2",
      TYPE_OPTIONS,
    );
    expect(valid.filters.minArea).toBe(50);
    expect(valid.filters.maxArea).toBe(100);
    expect(valid.status).toBe("STRUCTURED");
    expect(valid.warnings).toHaveLength(0);
  });
});

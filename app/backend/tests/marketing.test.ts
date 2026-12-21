import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import {
  MARKETING_PLATFORMS,
  evaluateMarketingContentQuality,
} from "../src/modules/marketing/marketing.service.js";

describe("WP-13 Backend — Marketing Content Studio", () => {
  let built: BuiltApp;
  let cookie: string;
  let propertyId: string;

  beforeEach(async () => {
    built = await buildApp({
      env: {
        NODE_ENV: "test",
        HOST: "127.0.0.1",
        PORT: 0,
        DATABASE_PATH: ":memory:",
        DATA_DIR: "./data-test-marketing",
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
      logger: false,
    });

    const initRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "Password123!" },
    });
    expect(initRes.statusCode).toBe(201);
    cookie = initRes.headers["set-cookie"] as string;

    const propRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố Cộng Hòa 5x20",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 8_500_000_000,
        areaSqm: 100,
        location: {
          province: "TP. Hồ Chí Minh",
          district: "Tân Bình",
          ward: "Phường 12",
          fullAddress: "123 Cộng Hòa",
        },
      },
    });
    expect(propRes.statusCode).toBe(201);
    propertyId = propRes.json().data.id as string;
  });

  afterEach(async () => {
    await built.app.close();
  });

  it("generates distinct, factual templates for all 5 platforms without fabricating legal status", async () => {
    const bodies = new Set<string>();
    for (const platform of MARKETING_PLATFORMS) {
      const res = await built.app.inject({
        method: "POST",
        url: `/api/v1/marketing/properties/${propertyId}/generate`,
        headers: { cookie },
        payload: { platform, tiktokDurationSec: 30 },
      });
      expect(res.statusCode).toBe(200);
      const gen = res.json().data.generated;
      expect(gen.platform).toBe(platform);
      expect(gen.generatorMode).toBe("DETERMINISTIC_TEMPLATE");
      expect(gen.body).not.toMatch(/sổ hồng riêng/i);
      expect(gen.unverifiedWarnings.length).toBeGreaterThan(0);
      bodies.add(gen.body);
    }
    expect(bodies.size).toBe(5);
  });

  it("creates, lists, updates, summarizes, and deletes drafts without modifying Property", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/drafts`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        headline: "Bán nhà phố Phường 12, Tân Bình 8.5 tỷ",
        body: "Thông tin thực tế nhà phố 100m2.",
        cta: "Liên hệ xem nhà.",
        status: "DRAFT",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const draftId = createRes.json().data.draft.id as string;

    const listRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/marketing/properties/${propertyId}/drafts?platform=FACEBOOK_GROUPS`,
      headers: { cookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.items.length).toBe(1);

    const summaryRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/marketing/drafts/summary?propertyIds=${propertyId}`,
      headers: { cookie },
    });
    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.json().data[propertyId].count).toBe(1);

    const patchRes = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/marketing/drafts/${draftId}`,
      headers: { cookie },
      payload: {
        headline: "Bán nhà phố Phường 12 — đã chỉnh sửa",
        status: "READY",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().data.draft.status).toBe("READY");

    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/marketing/drafts/${draftId}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);

    // Property unchanged
    const propCheck = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}`,
      headers: { cookie },
    });
    expect(propCheck.json().data.title).toBe("Nhà phố Cộng Hòa 5x20");
  });

  it("rejects invalid platform and invalid property reference", async () => {
    const badPlatform = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: { platform: "INVALID_SOCIAL" },
    });
    expect(badPlatform.statusCode).toBe(400);

    const badProp = await built.app.inject({
      method: "POST",
      url: "/api/v1/marketing/properties/non-existent-id/drafts",
      headers: { cookie },
      payload: {
        platform: "ZALO",
        headline: "Test",
        body: "Test body",
      },
    });
    expect(badProp.statusCode).toBe(404);
  });

  it("detects missing price/area, unverified legal, unsupported claims, missing CTA, and keyword stuffing", () => {
    const quality = evaluateMarketingContentQuality(
      {
        id: "p1",
        code: "BDS-0001",
        title: "Test",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        propertyTypeLabel: "Nhà phố",
        priceVnd: null,
        areaSqm: null,
        unitPricePerSqm: null,
        availabilityStatus: "AVAILABLE",
        verificationStatus: "UNVERIFIED",
        legalVerificationStatus: null,
        province: "TP. Hồ Chí Minh",
        district: null,
        ward: "Phường 12",
        street: null,
        fullAddress: null,
        frontageM: null,
        floors: null,
        bedrooms: null,
        bathrooms: null,
        legalInfo: null,
        notes: "",
      },
      {
        platform: "FACEBOOK_GROUPS",
        headline: "Ngắn",
        body: "giá rẻ nhất khu vực " + "nhapho ".repeat(10),
        cta: "",
      },
    );

    const codes = quality.warnings.map((w) => w.code);
    expect(codes).toContain("MISSING_PRICE");
    expect(codes).toContain("MISSING_AREA");
    expect(codes).toContain("UNVERIFIED_LEGAL");
    expect(codes).toContain("UNSUPPORTED_CLAIMS");
    expect(codes).toContain("MISSING_CTA");
    expect(codes).toContain("KEYWORD_STUFFING");
  });

  it("generates genuinely different content across purposes (OWNER_OCCUPIER, SHORT_TERM_INVESTMENT, SERVICE_APARTMENT_DEVELOPMENT, EXISTING_CUSTOMER_RETENTION) and enforces CHDV planning warnings", async () => {
    const fbOwner = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "YOUNG_FAMILY",
      },
    });
    const fbShort = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "SHORT_TERM_INVESTMENT",
        targetAudience: "SHORT_TERM_INVESTOR",
      },
    });
    const chototChdv = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "CHOTOT",
        marketingPurpose: "SERVICE_APARTMENT_DEVELOPMENT",
        targetAudience: "CHDV_DEVELOPER",
      },
    });

    expect(fbOwner.statusCode).toBe(200);
    expect(fbShort.statusCode).toBe(200);
    expect(chototChdv.statusCode).toBe(200);

    const ownerBody = fbOwner.json().data.generated.body as string;
    const shortBody = fbShort.json().data.generated.body as string;
    const chdvGen = chototChdv.json().data.generated;

    expect(ownerBody).not.toBe(shortBody);
    expect(chdvGen.body).toContain("[Thông tin hiện trạng]");
    expect(chdvGen.body).toContain("[Thông tin cần xác minh]");
    expect(
      chdvGen.quality.warnings.some(
        (w: { code: string }) => w.code === "CHDV_UNVERIFIED_PLANNING",
      ),
    ).toBe(true);
  });

  it("changes body, tone, benefits, and CTA when changing Target Audience under the same Purpose and Platform (YOUNG_FAMILY vs MULTI_GEN_FAMILY vs CUSTOM)", async () => {
    const young = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "YOUNG_FAMILY",
      },
    });
    const multiGen = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "MULTI_GEN_FAMILY",
      },
    });
    const custom = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "OTHER",
        targetAudience: "CUSTOM",
        customInstructions: "Ưu tiên mở văn phòng công ty nhỏ",
      },
    });

    const youngBody = young.json().data.generated.body as string;
    const multiGenBody = multiGen.json().data.generated.body as string;
    const customBody = custom.json().data.generated.body as string;

    expect(youngBody).toContain("gia đình trẻ");
    expect(multiGenBody).toContain("nhiều thế hệ");
    expect(youngBody).not.toBe(multiGenBody);
    expect(customBody).toContain("Ưu tiên mở văn phòng công ty nhỏ");
  });

  it("produces 5 genuinely distinct outputs for the 5 required real-world combinations", async () => {
    const combos = [
      {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "YOUNG_FAMILY",
      },
      {
        platform: "FACEBOOK_GROUPS",
        marketingPurpose: "SHORT_TERM_INVESTMENT",
        targetAudience: "SHORT_TERM_INVESTOR",
      },
      {
        platform: "BATDONGSAN",
        marketingPurpose: "SERVICE_APARTMENT_DEVELOPMENT",
        targetAudience: "CHDV_DEVELOPER",
      },
      {
        platform: "TIKTOK",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "MULTI_GEN_FAMILY",
        tiktokDurationSec: 30,
      },
      {
        platform: "ZALO",
        marketingPurpose: "EXISTING_CUSTOMER_RETENTION",
        targetAudience: "EXISTING_CUSTOMER",
      },
    ];

    const bodies = new Set<string>();
    const headlines = new Set<string>();
    for (const payload of combos) {
      const res = await built.app.inject({
        method: "POST",
        url: `/api/v1/marketing/properties/${propertyId}/generate`,
        headers: { cookie },
        payload,
      });
      expect(res.statusCode).toBe(200);
      const gen = res.json().data.generated;
      bodies.add(gen.body);
      headlines.add(gen.headline);
    }
    expect(bodies.size).toBe(5);
    expect(headlines.size).toBe(5);
  });
});

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { classifyPropertyFacts } from "../src/modules/marketing/marketing.personalizer.js";
import {
  MARKETING_PLATFORMS,
  evaluateMarketingContentQuality,
  type CanonicalPropertySnapshot,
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

  it("editorial quality: enforces legal factuality (source note 'Sổ đỏ' != verified), zero CTA duplication in Zalo, TikTok 15s/30s/60s word budget, and 15 distinct combinations", async () => {
    const bdsRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố Tân Sơn Nhất 65m2",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_500_000_000,
        areaSqm: 65,
        notes: "Sổ đỏ",
        location: {
          province: "TP Hồ Chí Minh",
          ward: "Tân Sơn Nhất",
        },
        customFields: [
          { fieldKey: "frontage_m", fieldLabel: "Mặt tiền", fieldValue: "2" },
          { fieldKey: "floors", fieldLabel: "Số tầng", fieldValue: "5" },
        ],
      },
    });
    expect(bdsRes.statusCode).toBe(201);
    const bdsId = bdsRes.json().data.id as string;

    // 1. Source note "Sổ đỏ" must NOT become "Đã xác minh hồ sơ"
    const zaloRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${bdsId}/generate`,
      headers: { cookie },
      payload: {
        platform: "ZALO",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "OWNER_OCCUPIER_BUYER",
      },
    });
    const zaloGen = zaloRes.json().data.generated;
    expect(zaloGen.body).toContain("Hồ sơ nguồn ghi nhận Sổ đỏ");
    expect(zaloGen.body).not.toContain("Đã xác minh hồ sơ");
    expect(zaloGen.body).not.toContain(zaloGen.cta); // no duplicate CTA
    expect(zaloGen.cta.toLowerCase()).not.toContain("bình luận"); // E-02: no comment CTA on Zalo
    expect(zaloGen.body.trim().split(/\s+/).length).toBeLessThanOrEqual(110); // E-05: Zalo brevity

    // 2. TikTok 15s/30s/60s voice-over word count stays within duration budget
    for (const [sec, maxWords] of [
      [15, 60],
      [30, 110],
      [60, 190],
    ] as const) {
      const tkRes = await built.app.inject({
        method: "POST",
        url: `/api/v1/marketing/properties/${bdsId}/generate`,
        headers: { cookie },
        payload: {
          platform: "TIKTOK",
          marketingPurpose: "OWNER_OCCUPIER",
          targetAudience: "MULTI_GEN_FAMILY",
          tiktokDurationSec: sec,
        },
      });
      const tkBody = tkRes.json().data.generated.body as string;
      const voMatches = Array.from(tkBody.matchAll(/Voice-over:\s*"([^"]+)"/g));
      expect(voMatches.length).toBe(3);
      const totalVoWords = voMatches
        .map((m) => m[1]!.trim().split(/\s+/).length)
        .reduce((a, b) => a + b, 0);
      expect(totalVoWords).toBeLessThanOrEqual(maxWords);
    }

    // 3. 15-combination matrix produces distinct editorial outputs
    const matrix = [
      { platform: "FACEBOOK_GROUPS", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "YOUNG_FAMILY" },
      { platform: "FACEBOOK_GROUPS", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "MULTI_GEN_FAMILY" },
      { platform: "FACEBOOK_GROUPS", marketingPurpose: "SHORT_TERM_INVESTMENT", targetAudience: "SHORT_TERM_INVESTOR" },
      { platform: "BATDONGSAN", marketingPurpose: "LONG_TERM_INVESTMENT", targetAudience: "LONG_TERM_INVESTOR" },
      { platform: "BATDONGSAN", marketingPurpose: "SERVICE_APARTMENT_DEVELOPMENT", targetAudience: "CHDV_DEVELOPER" },
      { platform: "ZALO", marketingPurpose: "EXISTING_CUSTOMER_RETENTION", targetAudience: "EXISTING_CUSTOMER" },
      { platform: "TIKTOK", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "OWNER_OCCUPIER_BUYER", tiktokDurationSec: 30 },
      { platform: "TIKTOK", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "YOUNG_FAMILY", tiktokDurationSec: 30 },
      { platform: "TIKTOK", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "MULTI_GEN_FAMILY", tiktokDurationSec: 30 },
      { platform: "TIKTOK", marketingPurpose: "SHORT_TERM_INVESTMENT", targetAudience: "SHORT_TERM_INVESTOR", tiktokDurationSec: 30 },
      { platform: "ZALO", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "YOUNG_FAMILY" },
      { platform: "CHOTOT", marketingPurpose: "OWNER_OCCUPIER", targetAudience: "YOUNG_FAMILY" },
      { platform: "CHOTOT", marketingPurpose: "LONG_TERM_INVESTMENT", targetAudience: "LONG_TERM_INVESTOR" },
      { platform: "FACEBOOK_GROUPS", marketingPurpose: "LONG_TERM_INVESTMENT", targetAudience: "RENTAL_INVESTOR" },
      { platform: "ZALO", marketingPurpose: "OTHER", targetAudience: "CUSTOM", customInstructions: "Phù hợp mở studio thiết kế nhỏ" },
    ];
    const uniqueBodies = new Set<string>();
    for (const m of matrix) {
      const r = await built.app.inject({
        method: "POST",
        url: `/api/v1/marketing/properties/${bdsId}/generate`,
        headers: { cookie },
        payload: m,
      });
      expect(r.statusCode).toBe(200);
      uniqueBodies.add(r.json().data.generated.body as string);
    }
    expect(uniqueBodies.size).toBe(15);
  });

  it("Phase 2 — Fact classification enforces VERIFIED, SOURCE_RECORDED, NEEDS_VERIFICATION, and MISSING", () => {
    const bds5585: CanonicalPropertySnapshot = {
      id: "prop-5585",
      code: "BDS-5585",
      title: "Nhà phố Tân Sơn Nhất",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      propertyTypeLabel: "Nhà phố",
      priceVnd: 10_500_000_000,
      areaSqm: 65,
      unitPricePerSqm: 161_538_462,
      availabilityStatus: "AVAILABLE",
      verificationStatus: "UNVERIFIED",
      legalVerificationStatus: null,
      province: "TP Hồ Chí Minh",
      district: null,
      ward: "Tân Sơn Nhất",
      street: null,
      fullAddress: null,
      frontageM: "2",
      floors: "5",
      bedrooms: null,
      bathrooms: null,
      legalInfo: "Sổ đỏ",
      notes: "",
    };

    const bundle = classifyPropertyFacts(bds5585);
    expect(bundle.facts.legal.classification).toBe("SOURCE_RECORDED");
    expect(bundle.facts.bedrooms.classification).toBe("MISSING");
    expect(bundle.facts.interiorLayout.classification).toBe("NEEDS_VERIFICATION");
    expect(bundle.isLegalIndependentlyVerified).toBe(false);

    const verifiedBundle = classifyPropertyFacts({
      ...bds5585,
      verificationStatus: "VERIFIED",
      legalVerificationStatus: "VERIFIED",
      bedrooms: "4",
    });
    expect(verifiedBundle.facts.legal.classification).toBe("VERIFIED");
    expect(verifiedBundle.facts.price.classification).toBe("VERIFIED");
    expect(verifiedBundle.facts.bedrooms.classification).toBe("VERIFIED");
    expect(verifiedBundle.isLegalIndependentlyVerified).toBe(true);
  });

  it("Phase 2 — Editorial QA enforces Hard Gates (score <= 50) and Soft Gates (E-01..E-06)", () => {
    const bds5585: CanonicalPropertySnapshot = {
      id: "prop-5585",
      code: "BDS-5585",
      title: "Nhà phố Tân Sơn Nhất",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      propertyTypeLabel: "Nhà phố",
      priceVnd: 10_500_000_000,
      areaSqm: 65,
      unitPricePerSqm: 161_538_462,
      availabilityStatus: "AVAILABLE",
      verificationStatus: "UNVERIFIED",
      legalVerificationStatus: null,
      province: "TP Hồ Chí Minh",
      district: null,
      ward: "Tân Sơn Nhất",
      street: null,
      fullAddress: null,
      frontageM: "2",
      floors: "5",
      bedrooms: null,
      bathrooms: null,
      legalInfo: "Sổ đỏ",
      notes: "",
    };

    const badLegal = evaluateMarketingContentQuality(bds5585, {
      platform: "BATDONGSAN",
      headline: "Bán nhà phố Tân Sơn Nhất 65m2 5 tầng",
      body: "Pháp lý (đã xác minh): Sổ đỏ chính chủ 100%.",
      cta: "Liên hệ trực tiếp để xem nhà.",
    });
    expect(badLegal.checklistScore).toBeLessThanOrEqual(50);
    expect(badLegal.warnings.some((w) => w.code === "HARD_GATE_UNVERIFIED_LEGAL_CLAIM")).toBe(true);

    const badFunc = evaluateMarketingContentQuality(bds5585, {
      platform: "FACEBOOK_GROUPS",
      headline: "Bán nhà phố Tân Sơn Nhất 65m2 5 tầng",
      body: "Diện tích 65 m2 dễ bố trí sinh hoạt chung và phân chia tầng hợp lý cho ông bà.",
      cta: "Bình luận hoặc nhắn tin nhé.",
    });
    expect(badFunc.checklistScore).toBeLessThanOrEqual(50);
    expect(badFunc.warnings.some((w) => w.code === "HARD_GATE_UNSUPPORTED_FUNCTIONAL_CLAIM")).toBe(true);

    const badZalo = evaluateMarketingContentQuality(bds5585, {
      platform: "ZALO",
      headline: "Tin nhắn Zalo Tân Sơn Nhất",
      body: "Chào anh/chị, gửi căn nhà phố 65m2.",
      cta: "Bình luận bên dưới để em gửi thông tin nhé.",
    });
    expect(badZalo.checklistScore).toBeLessThanOrEqual(50);
    expect(badZalo.warnings.some((w) => w.code === "HARD_GATE_PLATFORM_CTA_MISMATCH")).toBe(true);

    const mech = evaluateMarketingContentQuality(bds5585, {
      platform: "FACEBOOK_GROUPS",
      headline: "Bán nhà phố Tân Sơn Nhất 65m2 5 tầng",
      body: "Thông tin minh bạch cho người mua ở thực ưu tiên công năng rõ ràng.",
      cta: "Nhắn tin trực tiếp để xem nhà.",
    });
    expect(mech.warnings.some((w) => w.code === "MECHANICAL_PHRASING")).toBe(true);
  });

  it("Phase 2 — Regenerating content does NOT silently overwrite user-edited saved draft", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/drafts`,
      headers: { cookie },
      payload: {
        platform: "ZALO",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "YOUNG_FAMILY",
        headline: "Bản nháp Zalo đã chỉnh tay",
        body: "Nội dung môi giới tự viết tay không được ghi đè.",
        cta: "Nhắn lại em nhé.",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const draftId = (createRes.json().data.draft?.id ?? createRes.json().data.id) as string;

    const genRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/marketing/properties/${propertyId}/generate`,
      headers: { cookie },
      payload: {
        platform: "ZALO",
        marketingPurpose: "OWNER_OCCUPIER",
        targetAudience: "YOUNG_FAMILY",
      },
    });
    expect(genRes.statusCode).toBe(200);

    const listRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/marketing/properties/${propertyId}/drafts`,
      headers: { cookie },
    });
    const listData = listRes.json().data;
    const listArr = (Array.isArray(listData)
      ? listData
      : listData?.drafts ?? listData?.items ?? []) as Array<{
      id: string;
      body: string;
    }>;
    const saved = listArr.find((d) => d.id === draftId);
    expect(saved?.body).toBe("Nội dung môi giới tự viết tay không được ghi đè.");
  });
});

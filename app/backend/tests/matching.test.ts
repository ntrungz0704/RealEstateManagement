import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import {
  DEFAULT_FIT_WEIGHTS,
  evaluateCustomerFit,
  validateFitWeights,
} from "../src/modules/matching/matching.service.js";

describe("WP-12 Backend — Customer Property Matching (Customer Fit Score)", () => {
  let built: BuiltApp;
  let cookie: string;

  beforeEach(async () => {
    built = await buildApp({
      env: {
        NODE_ENV: "test",
        HOST: "127.0.0.1",
        PORT: 0,
        DATABASE_PATH: ":memory:",
        DATA_DIR: "./data-test-matching",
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
  });

  afterEach(async () => {
    await built.app.close();
  });

  it("validates weights strictly and rejects invalid weights", () => {
    expect(() => validateFitWeights(DEFAULT_FIT_WEIGHTS)).not.toThrow();
    expect(() =>
      validateFitWeights({
        price: 50,
        location: 50,
        area: 20,
        propertyType: 0,
        legal: 0,
      }),
    ).toThrow(/100%/);
    expect(() =>
      validateFitWeights({
        price: -10,
        location: 50,
        area: 30,
        propertyType: 20,
        legal: 10,
      }),
    ).toThrow(/0 đến 100/);
  });

  it("returns CHUA_DU_DU_LIEU when customer has no requirements or property misses all evaluated fields", () => {
    const resNoReq = evaluateCustomerFit(
      {
        id: "c1",
        budgetMinVnd: null,
        budgetMaxVnd: null,
        preferredPropertyType: null,
        preferredAreaMinSqm: null,
        preferredAreaMaxSqm: null,
        preferredLocation: null,
      },
      {
        id: "p1",
        code: "BDS-0001",
        title: "Nhà phố Bình Thạnh",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 4_800_000_000,
        areaSqm: 55,
        verificationStatus: "UNVERIFIED",
        province: "TP. Hồ Chí Minh",
        district: "Bình Thạnh",
        ward: "Phường 25",
        fullAddress: "123 Điện Biên Phủ",
        legalVerificationStatus: null,
      },
    );
    expect(resNoReq.score).toBeNull();
    expect(resNoReq.classification).toBe("CHUA_DU_DU_LIEU");

    const resMissingProp = evaluateCustomerFit(
      {
        id: "c2",
        budgetMinVnd: null,
        budgetMaxVnd: 5_000_000_000,
        preferredPropertyType: null,
        preferredAreaMinSqm: 50,
        preferredAreaMaxSqm: null,
        preferredLocation: null,
      },
      {
        id: "p2",
        code: "BDS-0002",
        title: "Chưa đủ thông tin",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: null,
        areaSqm: null,
        verificationStatus: "UNVERIFIED",
        province: null,
        district: null,
        ward: null,
        fullAddress: null,
        legalVerificationStatus: null,
      },
    );
    expect(resMissingProp.score).toBeNull();
    expect(resMissingProp.classification).toBe("CHUA_DU_DU_LIEU");
  });

  it("separates hard conflicts from weighted score and keeps unknown legal status as UNKNOWN", () => {
    const matched = evaluateCustomerFit(
      {
        id: "c1",
        budgetMinVnd: null,
        budgetMaxVnd: 5_000_000_000,
        preferredPropertyType: "TOWNHOUSE",
        preferredAreaMinSqm: 50,
        preferredAreaMaxSqm: null,
        preferredLocation: "Bình Thạnh",
      },
      {
        id: "p1",
        code: "BDS-0001",
        title: "Nhà phố Bình Thạnh",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 4_800_000_000,
        areaSqm: 55,
        verificationStatus: "UNVERIFIED",
        province: "TP. Hồ Chí Minh",
        district: "Bình Thạnh",
        ward: "Phường 25",
        fullAddress: "123 Điện Biên Phủ",
        legalVerificationStatus: null,
      },
    );

    expect(matched.hasHardConflict).toBe(false);
    expect(matched.score).toBe(100);
    expect(matched.classification).toBe("RAT_PHU_HOP");
    const legalCrit = matched.criteria.find((c) => c.key === "legal");
    expect(legalCrit?.status).toBe("UNKNOWN");

    const conflict = evaluateCustomerFit(
      {
        id: "c1",
        budgetMinVnd: null,
        budgetMaxVnd: 5_000_000_000,
        preferredPropertyType: "TOWNHOUSE",
        preferredAreaMinSqm: 50,
        preferredAreaMaxSqm: null,
        preferredLocation: "Bình Thạnh",
      },
      {
        id: "p2",
        code: "BDS-0002",
        title: "Nhà phố Bình Thạnh vượt ngân sách",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 7_500_000_000,
        areaSqm: 60,
        verificationStatus: "VERIFIED",
        province: "TP. Hồ Chí Minh",
        district: "Bình Thạnh",
        ward: "Phường 25",
        fullAddress: "456 Xô Viết Nghệ Tĩnh",
        legalVerificationStatus: "VERIFIED",
      },
    );

    expect(conflict.hasHardConflict).toBe(true);
    expect(conflict.classification).toBe("KHONG_PHU_HOP");
    expect(conflict.hardConflicts.length).toBe(1);
  });

  it("evaluates different scores for different customers via API and recomputes after updates without mutating Property", async () => {
    const propRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố Bình Thạnh 55m2",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 4_800_000_000,
        areaSqm: 55,
        location: {
          province: "TP. Hồ Chí Minh",
          district: "Bình Thạnh",
          ward: "Phường 25",
        },
      },
    });
    expect(propRes.statusCode).toBe(201);
    const propId = propRes.json().data.id as string;

    const custARes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie },
      payload: {
        fullName: "Khách A",
        budgetMaxVnd: 5_000_000_000,
        preferredAreaMinSqm: 50,
        preferredLocation: "Bình Thạnh",
        preferredPropertyType: "TOWNHOUSE",
      },
    });
    expect(custARes.statusCode).toBe(201);
    const custAJson = custARes.json();
    const custAId = (custAJson.data?.id ?? custAJson.id) as string;

    const custBRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie },
      payload: {
        fullName: "Khách B",
        budgetMaxVnd: 3_000_000_000,
        preferredLocation: "Quận 7",
        preferredPropertyType: "APARTMENT",
      },
    });
    expect(custBRes.statusCode).toBe(201);
    const custBJson = custBRes.json();
    const custBId = (custBJson.data?.id ?? custBJson.id) as string;

    const matchA = await built.app.inject({
      method: "GET",
      url: `/api/v1/matching/customers/${custAId}/properties/${propId}`,
      headers: { cookie },
    });
    expect(matchA.statusCode).toBe(200);
    expect(matchA.json().data.result.classification).toBe("RAT_PHU_HOP");

    const matchB = await built.app.inject({
      method: "GET",
      url: `/api/v1/matching/customers/${custBId}/properties/${propId}`,
      headers: { cookie },
    });
    expect(matchB.statusCode).toBe(200);
    expect(matchB.json().data.result.classification).toBe("KHONG_PHU_HOP");

    // Update customer A budget below property price -> recomputes immediately
    await built.app.inject({
      method: "PATCH",
      url: `/api/v1/customers/${custAId}`,
      headers: { cookie },
      payload: { budgetMaxVnd: 4_000_000_000 },
    });
    const matchAAfter = await built.app.inject({
      method: "GET",
      url: `/api/v1/matching/customers/${custAId}/properties/${propId}`,
      headers: { cookie },
    });
    expect(matchAAfter.json().data.result.classification).toBe("KHONG_PHU_HOP");
    expect(matchAAfter.json().data.result.hasHardConflict).toBe(true);

    // Verify Property was not mutated
    const propCheck = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
    });
    expect(propCheck.json().data.priceVnd).toBe(4_800_000_000);
  });
});

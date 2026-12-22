import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import {
  normalizeExternalImageUrl,
  PropertyImageService,
} from "../src/modules/property/propertyImage.service.js";

describe("WP-IMAGE-01 Phase 1 — Property Image Intelligence & Media Pipeline", () => {
  let built: BuiltApp;
  let cookie: string;

  beforeAll(async () => {
    built = await buildApp({
      DATABASE_PATH: ":memory:",
    });

    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "Password123!" },
    });
    expect([201, 409]).toContain(setupRes.statusCode);

    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "admin", password: "Password123!" },
    });
    expect(loginRes.statusCode).toBe(200);
    const setCookie = loginRes.headers["set-cookie"];
    cookie = Array.isArray(setCookie) ? setCookie[0]! : String(setCookie ?? "");
  }, 30000);

  afterAll(async () => {
    await built?.app.close();
  });

  it("normalizeExternalImageUrl enforces HTTPS-only, strips tracking params, and rejects private/SSRF hosts", () => {
    expect(
      normalizeExternalImageUrl(
        "https://cdn.example.com/photos/house1.jpg?utm_source=fb&fbclid=123&w=800#top",
      ),
    ).toBe("https://cdn.example.com/photos/house1.jpg?w=800");

    expect(normalizeExternalImageUrl("http://cdn.example.com/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://localhost/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://127.0.0.1/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://192.168.1.10/a.jpg")).toBeNull();
    expect(normalizeExternalImageUrl("https://169.254.169.254/latest")).toBeNull();
    expect(normalizeExternalImageUrl("javascript:alert(1)")).toBeNull();
  });

  it("applyPropertyImageMigrations is idempotent on repeated execution", async () => {
    await expect(
      applyPropertyImageMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
    await expect(
      applyPropertyImageMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
  });

  it("confirmCreate persists approvedImageUrls idempotently with PERMISSION_REQUIRED default and isPrimary=false", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/api/v1/collection/confirm-create",
      headers: { cookie },
      payload: {
        sourceUrl: "https://example.com/listing/123",
        title: "Nhà phố Tân Sơn Nhất 65m2",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_500_000_000,
        areaSqm: 65,
        approvedImageUrls: [
          "https://cdn.example.com/img1.jpg?utm_source=test",
          "https://cdn.example.com/img1.jpg?fbclid=xyz", // duplicate after normalization
          "https://cdn.example.com/img2.jpg",
          "http://insecure.example.com/img3.jpg", // rejected (non-HTTPS)
          "https://127.0.0.1/ssrf.jpg", // rejected (private host)
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const propertyId = res.json().data.propertyId as string;

    const imgRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/images`,
      headers: { cookie },
    });
    expect(imgRes.statusCode).toBe(200);
    const items = imgRes.json().data as Array<{
      id: string;
      originType: string;
      isPrimary: boolean;
      authorizationStatus: string;
      displayPermission: string;
      canDisplayImage: boolean;
      canUseForMarketing: boolean;
      originalUrl: string;
    }>;

    // Only 2 valid unique HTTPS URLs persisted
    expect(items.length).toBe(2);
    for (const item of items) {
      expect(item.originType).toBe("EXTERNAL_DISCOVERED");
      expect(item.isPrimary).toBe(false);
      expect(item.authorizationStatus).toBe("PERMISSION_REQUIRED");
      expect(item.displayPermission).toBe("PERMISSION_REQUIRED");
      expect(item.canDisplayImage).toBe(false);
      expect(item.canUseForMarketing).toBe(false);
    }

    // Batch thumbnails must NOT expose PERMISSION_REQUIRED external refs
    const thumbRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties/thumbnails/batch",
      headers: { cookie },
      payload: { propertyIds: [propertyId] },
    });
    expect(thumbRes.statusCode).toBe(200);
    expect(thumbRes.json().data[propertyId]).toBeUndefined();

    // Soft-remove first image reference
    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${propertyId}/images/${items[0]!.id}`,
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);

    const afterDel = await built.app.inject({
      method: "GET",
      url: `/api/v1/properties/${propertyId}/images`,
      headers: { cookie },
    });
    expect(afterDel.json().data.length).toBe(1);
  });

  it("synthetic scale benchmark: batch thumbnail lookup across 20 properties with 200 image references completes in < 100ms", async () => {
    const svc = new PropertyImageService(built.dbConn.db);
    const propIds: string[] = [];

    for (let i = 0; i < 20; i++) {
      const createRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/properties",
        headers: { cookie },
        payload: {
          title: `Synthetic Prop ${i}`,
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: 5_000_000_000,
          areaSqm: 50,
        },
      });
      const pid = createRes.json().data.id as string;
      propIds.push(pid);
      await svc.registerDiscoveredImages({
        propertyId: pid,
        sourceListingUrl: `https://example.com/p/${i}`,
        imageUrls: Array.from(
          { length: 10 },
          (_, k) => `https://cdn.example.com/p/${i}/img-${k}.jpg`,
        ),
      });
    }

    const start = performance.now();
    const map = await svc.getPrimaryThumbnailsBatch(propIds);
    const elapsedMs = performance.now() - start;

    expect(typeof map).toBe("object");
    expect(elapsedMs).toBeLessThan(100);
  }, 30000);
});

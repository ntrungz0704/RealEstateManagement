import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

const SYNTHETIC_JSONLD_HTML = `<!doctype html>
<html lang="vi">
<head>
  <title>Bán nhà phố 4 tầng đường Cộng Hòa</title>
  <meta property="og:title" content="Bán nhà phố 4 tầng đường Cộng Hòa" />
  <meta property="og:description" content="Nhà phố đẹp 65 m2 giá 8.5 tỷ sổ hồng riêng" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Residence",
    "name": "Bán nhà phố 4 tầng đường Cộng Hòa",
    "description": "Nhà phố 65 m2 giá 8.5 tỷ",
    "offers": { "price": "8500000000", "priceCurrency": "VND" },
    "floorSize": { "value": 65 },
    "address": {
      "streetAddress": "123 Cộng Hòa",
      "addressLocality": "Tân Bình",
      "addressRegion": "TP Hồ Chí Minh"
    }
  }
  </script>
</head>
<body><h1>Bán nhà phố 4 tầng đường Cộng Hòa</h1></body>
</html>`;

async function createAuthedApp(htmlFixture: string) {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: "test",
    DATABASE_PATH: ":memory:",
  });
  const built = await buildApp({
    logger: false,
    env,
    collectionFetchOptions: {
      dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchImpl: async () =>
        new Response(htmlFixture, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    },
  });

  const setupRes = await built.app.inject({
    method: "POST",
    url: "/api/v1/auth/setup",
    payload: { username: "admin", password: "ValidPassword123!" },
  });
  const cookie = extractCookie(setupRes.headers["set-cookie"]);
  return { ...built, cookie };
}

describe("WP-08 Integration — Single URL Collection, TQ-01 & Provenance", () => {
  it("enforces 401 authentication on collection endpoints", async () => {
    const { app, dbConn } = await createAuthedApp(SYNTHETIC_JSONLD_HTML);
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/v1/collection/scan",
        payload: { url: "https://example.com/listing-1" },
      });
      expect(res.statusCode).toBe(401);
    } finally {
      await app.close();
      dbConn.close();
    }
  });

  it("scans HTML with JSON-LD, confirms create with idempotency, and links existing property without overwriting", async () => {
    const { app, dbConn, cookie } = await createAuthedApp(SYNTHETIC_JSONLD_HTML);
    try {
      // 1. Scan URL (read-only preview)
      const scanRes = await app.inject({
        method: "POST",
        url: "/api/v1/collection/scan",
        headers: { cookie },
        payload: { url: "https://example.com/listing-1" },
      });
      expect(scanRes.statusCode).toBe(200);
      const scanBody = scanRes.json();
      expect(scanBody.ok).toBe(true);
      expect(scanBody.data.normalized.title).toBe(
        "Bán nhà phố 4 tầng đường Cộng Hòa",
      );
      expect(scanBody.data.normalized.priceVnd).toBe(8500000000);
      expect(scanBody.data.normalized.areaSqm).toBe(65);
      expect(scanBody.data.duplicate.classification).toBe("LOW");

      // 2. Confirm Create with idempotencyKey
      const createPayload = {
        sourceUrl: "https://example.com/listing-1",
        title: "Bán nhà phố 4 tầng đường Cộng Hòa",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 8500000000,
        areaSqm: 65,
        province: "TP Hồ Chí Minh",
        district: "Tân Bình",
        fullAddress: "123 Cộng Hòa, Tân Bình, TP Hồ Chí Minh",
        idempotencyKey: "wp08-test-key-1",
      };
      const create1 = await app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie },
        payload: createPayload,
      });
      expect(create1.statusCode).toBe(201);
      const created = create1.json().data;
      expect(created.propertyCode).toMatch(/^BDS-/);

      // Replay with same idempotencyKey must not create duplicate
      const create2 = await app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie },
        payload: createPayload,
      });
      expect(create2.statusCode).toBe(200);
      expect(create2.json().data.propertyId).toBe(created.propertyId);
      expect(create2.json().data.idempotentReplay).toBe(true);

      // Same idempotencyKey with DIFFERENT payload must return 409 IDEMPOTENCY_KEY_CONFLICT
      const createConflict = await app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie },
        payload: { ...createPayload, title: "Tiêu đề khác gây xung đột" },
      });
      expect(createConflict.statusCode).toBe(409);
      expect(createConflict.json().error.code).toBe("IDEMPOTENCY_KEY_CONFLICT");

      // 3. Re-scan same listing -> TQ-01 detects duplicate candidate
      const rescan = await app.inject({
        method: "POST",
        url: "/api/v1/collection/scan",
        headers: { cookie },
        payload: { url: "https://example.com/listing-1" },
      });
      expect(rescan.statusCode).toBe(200);
      expect(["HIGH", "MEDIUM"]).toContain(
        rescan.json().data.duplicate.classification,
      );

      // 4. Confirm Link to existing property (must NOT overwrite existing property fields)
      const linkRes = await app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-link",
        headers: { cookie },
        payload: {
          sourceUrl: "https://example.com/listing-1-mirror",
          propertyId: created.propertyId,
          idempotencyKey: "wp08-link-key-1",
        },
      });
      expect(linkRes.statusCode).toBe(201);
      expect(linkRes.json().data.propertyId).toBe(created.propertyId);

      // Verify existing property title/price remained untouched
      const propRes = await app.inject({
        method: "GET",
        url: `/api/v1/properties/${created.propertyId}`,
        headers: { cookie },
      });
      expect(propRes.statusCode).toBe(200);
      expect(propRes.json().data.title).toBe(
        "Bán nhà phố 4 tầng đường Cộng Hòa",
      );
      expect(propRes.json().data.priceVnd).toBe(8500000000);
    } finally {
      await app.close();
      dbConn.close();
    }
  });
});

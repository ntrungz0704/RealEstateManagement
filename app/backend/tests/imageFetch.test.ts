import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as schema from "../src/core/db/schema.js";
import { propertyImages } from "../src/core/db/schema.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import {
  detectImageSignature,
  ImageFetchError,
  ImageFetchService,
} from "../src/modules/property/imageFetch.service.js";

// Valid minimal magic-byte payloads
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");
const FAKE_HTML = Buffer.from("<html><body>Not an image</body></html>", "utf8");

describe("WP-IMAGE-01C — Permission Model & Secure ImageFetchService", () => {
  let client: Client;
  let db: LibSQLDatabase<typeof schema>;
  let propAId: string;
  let propBId: string;
  let server: http.Server;
  let baseUrl: string;
  let requestHits = 0;

  beforeAll(async () => {
    client = createClient({ url: ":memory:" });
    db = drizzle(client, { schema });

    // Minimal prerequisite tables for foreign keys in isolated :memory: DB
    await client.execute(`CREATE TABLE IF NOT EXISTS properties (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS property_sources (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS source_records (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS property_media (id TEXT PRIMARY KEY)`);
    await applyPropertyImageMigrations(client);
    // Verify idempotent repeated migration
    await applyPropertyImageMigrations(client);

    propAId = randomUUID();
    propBId = randomUUID();
    await client.execute({ sql: `INSERT INTO properties (id) VALUES (?)`, args: [propAId] });
    await client.execute({ sql: `INSERT INTO properties (id) VALUES (?)`, args: [propBId] });

    // Isolated local test HTTP server for controlled response fixtures
    server = http.createServer((req, res) => {
      requestHits++;
      if (req.url === "/valid.png") {
        res.writeHead(200, { "Content-Type": "image/png" });
        res.end(VALID_PNG);
      } else if (req.url === "/mismatch.png") {
        // Claims image/png but sends JPEG bytes
        res.writeHead(200, { "Content-Type": "image/png" });
        res.end(VALID_JPEG);
      } else if (req.url === "/html-error") {
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(FAKE_HTML);
      } else if (req.url === "/oversized") {
        res.writeHead(200, { "Content-Type": "image/png" });
        res.end(Buffer.concat([VALID_PNG, Buffer.alloc(2048, 0x41)]));
      } else if (req.url === "/slow") {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "Content-Type": "image/png" });
            res.end(VALID_PNG);
          }
        }, 500);
      } else if (req.url === "/redirect-loop") {
        res.writeHead(302, { Location: "/redirect-loop" });
        res.end();
      } else if (req.url === "/redirect-to-private") {
        res.writeHead(302, { Location: "https://127.0.0.1/secret.png" });
        res.end();
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }, 30000);

  afterAll(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    client?.close();
  });

  async function insertImageRow(overrides: Partial<typeof propertyImages.$inferInsert>) {
    const id = randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertyImages).values({
      id,
      propertyId: propAId,
      originType: "EXTERNAL_DISCOVERED",
      originalUrl: `${baseUrl}/valid.png`,
      normalizedUrl: `${baseUrl}/valid.png?id=${id}`,
      displayOrder: 0,
      isPrimary: false,
      imageRole: "GENERAL",
      status: "ACTIVE",
      discoveredAt: now,
      extractionMethod: "SINGLE_URL_SCAN",
      authorizationStatus: "PERMISSION_REQUIRED",
      displayPermission: "PERMISSION_REQUIRED",
      cachePermission: "PERMISSION_REQUIRED",
      retentionPermission: "NOT_ALLOWED",
      commercialReusePermission: "NOT_ALLOWED",
      lastFetchStatus: "NEVER",
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
    return id;
  }

  it("detectImageSignature identifies JPEG, PNG, WebP and rejects HTML/empty", () => {
    expect(detectImageSignature(VALID_JPEG)).toBe("image/jpeg");
    expect(detectImageSignature(VALID_PNG)).toBe("image/png");
    expect(detectImageSignature(VALID_WEBP)).toBe("image/webp");
    expect(detectImageSignature(FAKE_HTML)).toBeNull();
    expect(detectImageSignature(Buffer.alloc(0))).toBeNull();
  });

  it("blocks PERMISSION_REQUIRED, NOT_ALLOWED, expired, malformed JSON, and out-of-condition operations", async () => {
    const svc = new ImageFetchService(db, {
      allowUnsafeLocalHttpForTesting: true,
    });

    // 1. PERMISSION_REQUIRED
    const id1 = await insertImageRow({});
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: id1, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "PERMISSION_REQUIRED" });

    // 2. NOT_ALLOWED (RETAIN is NOT_ALLOWED even if CACHE is VERIFIED_ALLOWED)
    const id2 = await insertImageRow({
      cachePermission: "VERIFIED_ALLOWED",
      retentionPermission: "NOT_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: id2, operation: "RETAIN" }),
    ).rejects.toMatchObject({ code: "PERMISSION_REQUIRED" });

    // 3. Expired permission
    const id3 = await insertImageRow({
      cachePermission: "VERIFIED_ALLOWED",
      permissionExpiresAt: "2020-01-01T00:00:00.000Z",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: id3, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "PERMISSION_EXPIRED" });

    // 4. ALLOWED_WITH_CONDITIONS rejects operation outside allowedOperations
    const id4 = await insertImageRow({
      cachePermission: "ALLOWED_WITH_CONDITIONS",
      permissionConditionsJson: JSON.stringify({ allowedOperations: ["DISPLAY"] }),
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: id4, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "PERMISSION_CONDITION_FAILED" });

    // 5. Malformed or unknown-key permission JSON fails closed
    const id5 = await insertImageRow({
      cachePermission: "ALLOWED_WITH_CONDITIONS",
      permissionConditionsJson: "{invalid json",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: id5, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "PERMISSION_CONDITION_FAILED" });

    // 6. Image belonging to another Property is rejected
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propBId, imageId: id2, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "IMAGE_NOT_FOUND" });
  });

  it("blocks SSRF: private IPv4/IPv6, DNS rebinding, non-HTTPS, and credentials in URL (with sanitized errors)", async () => {
    const strictSvc = new ImageFetchService(db, {
      dnsLookup: async (host) => {
        if (host === "rebind.example.com") {
          return [{ address: "127.0.0.1", family: 4 }];
        }
        if (host === "ipv6priv.example.com") {
          return [{ address: "::1", family: 6 }];
        }
        return [{ address: "93.184.216.34", family: 4 }];
      },
    });

    for (const badUrl of [
      "http://example.com/a.png",
      "https://user:pass@example.com/a.png",
      "https://127.0.0.1/a.png",
      "https://[::1]/a.png",
      "https://rebind.example.com/a.png",
      "https://ipv6priv.example.com/a.png",
    ]) {
      const id = await insertImageRow({
        originalUrl: badUrl,
        cachePermission: "VERIFIED_ALLOWED",
      });
      try {
        await strictSvc.fetchAuthorizedImage({
          propertyId: propAId,
          imageId: id,
          operation: "CACHE",
        });
        expect.unreachable("Should have thrown SSRF_BLOCKED");
      } catch (err) {
        expect(err).toBeInstanceOf(ImageFetchError);
        expect((err as ImageFetchError).code).toBe("SSRF_BLOCKED");
        // Must not leak internal IP addresses in error message
        expect((err as ImageFetchError).message).not.toContain("127.0.0.1");
        expect((err as ImageFetchError).message).not.toContain("::1");
      }
    }
  });

  it("validates redirects, MIME/signature mismatch, HTML rejection, oversized files, timeout, and in-flight dedup", async () => {
    const svc = new ImageFetchService(db, {
      allowUnsafeLocalHttpForTesting: true,
      maxBytes: 1024,
      timeoutMs: 150,
      maxRedirects: 3,
    });

    // Valid PNG succeeds & cleans up temp file
    const validId = await insertImageRow({
      originalUrl: `${baseUrl}/valid.png`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    const ok = await svc.fetchAuthorizedImage({
      propertyId: propAId,
      imageId: validId,
      operation: "CACHE",
    });
    expect(ok.detectedMimeType).toBe("image/png");
    expect(ok.byteLength).toBe(VALID_PNG.length);
    expect(ok.tempCleanedUp).toBe(true);

    // MIME/signature mismatch rejected
    const mismatchId = await insertImageRow({
      originalUrl: `${baseUrl}/mismatch.png`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: mismatchId, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });

    // HTML error page rejected
    const htmlId = await insertImageRow({
      originalUrl: `${baseUrl}/html-error`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: htmlId, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });

    // Oversized file rejected (> 1024 bytes)
    const bigId = await insertImageRow({
      originalUrl: `${baseUrl}/oversized`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: bigId, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });

    // Timeout rejected
    const slowId = await insertImageRow({
      originalUrl: `${baseUrl}/slow`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: slowId, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "FETCH_TIMEOUT" });

    // Redirect loop > 3 hops rejected
    const loopId = await insertImageRow({
      originalUrl: `${baseUrl}/redirect-loop`,
      cachePermission: "VERIFIED_ALLOWED",
    });
    await expect(
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: loopId, operation: "CACHE" }),
    ).rejects.toMatchObject({ code: "REDIRECT_BLOCKED" });

    // In-flight deduplication: 3 simultaneous calls hit server only once
    const hitsBefore = requestHits;
    const [r1, r2, r3] = await Promise.all([
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: validId, operation: "CACHE" }),
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: validId, operation: "CACHE" }),
      svc.fetchAuthorizedImage({ propertyId: propAId, imageId: validId, operation: "CACHE" }),
    ]);
    expect(r1.sha256).toBe(r2.sha256);
    expect(r2.sha256).toBe(r3.sha256);
    expect(requestHits - hitsBefore).toBe(1);
  });
});

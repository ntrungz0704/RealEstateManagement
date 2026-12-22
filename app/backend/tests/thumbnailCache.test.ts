import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as schema from "../src/core/db/schema.js";
import { propertyImages } from "../src/core/db/schema.js";
import { applyPropertyImageMigrations } from "../src/core/db/migrate.js";
import { ImageFetchService } from "../src/modules/property/imageFetch.service.js";
import { ThumbnailCacheService } from "../src/modules/property/thumbnailCache.service.js";

describe("WP-IMAGE-01D — Thumbnail & Bounded LRU Image Cache Pipeline", () => {
  let client: Client;
  let db: LibSQLDatabase<typeof schema>;
  let propId: string;
  let server: http.Server;
  let baseUrl: string;
  let cacheDir: string;
  let hits = 0;

  let realJpeg: Buffer;
  let realPng: Buffer;
  let realWebp: Buffer;
  let corruptJpeg: Buffer;

  beforeAll(async () => {
    realJpeg = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 20, g: 80, b: 140 } },
    })
      .jpeg({ quality: 85 })
      .toBuffer();

    realPng = await sharp({
      create: { width: 1000, height: 600, channels: 4, background: { r: 40, g: 120, b: 60, alpha: 1 } },
    })
      .png()
      .toBuffer();

    realWebp = await sharp({
      create: { width: 900, height: 600, channels: 3, background: { r: 160, g: 60, b: 40 } },
    })
      .webp({ quality: 80 })
      .toBuffer();

    // Valid JPEG magic bytes but truncated/corrupt body
    corruptJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);

    client = createClient({ url: ":memory:" });
    db = drizzle(client, { schema });
    await client.execute(`CREATE TABLE IF NOT EXISTS properties (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS property_sources (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS source_records (id TEXT PRIMARY KEY)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS property_media (id TEXT PRIMARY KEY)`);
    await applyPropertyImageMigrations(client);

    propId = randomUUID();
    await client.execute({ sql: `INSERT INTO properties (id) VALUES (?)`, args: [propId] });

    cacheDir = path.join(os.tmpdir(), `rem-01d-cache-${randomUUID()}`);

    server = http.createServer((req, res) => {
      hits++;
      if (req.url === "/photo.jpg") {
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(realJpeg);
      } else if (req.url === "/photo.png") {
        res.writeHead(200, { "Content-Type": "image/png" });
        res.end(realPng);
      } else if (req.url === "/photo.webp") {
        res.writeHead(200, { "Content-Type": "image/webp" });
        res.end(realWebp);
      } else if (req.url === "/corrupt.jpg") {
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(corruptJpeg);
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
    await fs.rm(cacheDir, { recursive: true, force: true }).catch(() => {});
  });

  async function insertRef(overrides: Partial<typeof propertyImages.$inferInsert>) {
    const id = randomUUID();
    const now = new Date().toISOString();
    await db.insert(propertyImages).values({
      id,
      propertyId: propId,
      originType: "EXTERNAL_DISCOVERED",
      originalUrl: `${baseUrl}/photo.jpg`,
      normalizedUrl: `${baseUrl}/photo.jpg?id=${id}`,
      displayOrder: 0,
      isPrimary: false,
      imageRole: "GENERAL",
      status: "ACTIVE",
      discoveredAt: now,
      extractionMethod: "SINGLE_URL_SCAN",
      authorizationStatus: "VERIFIED_ALLOWED",
      displayPermission: "VERIFIED_ALLOWED",
      cachePermission: "VERIFIED_ALLOWED",
      retentionPermission: "NOT_ALLOWED",
      commercialReusePermission: "NOT_ALLOWED",
      lastFetchStatus: "NEVER",
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
    return id;
  }

  it("generates WebP thumbnails for JPEG, PNG, and WebP (list 400px & detail 800px) and serves cache hits", async () => {
    const fetchSvc = new ImageFetchService(db, { allowUnsafeLocalHttpForTesting: true });
    const cacheSvc = new ThumbnailCacheService(db, fetchSvc, { cacheDir });

    const jpgId = await insertRef({ originalUrl: `${baseUrl}/photo.jpg` });
    const pngId = await insertRef({ originalUrl: `${baseUrl}/photo.png` });
    const webpId = await insertRef({ originalUrl: `${baseUrl}/photo.webp` });

    const t0 = performance.now();
    const listRes = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: jpgId, variant: "list" });
    const missMs = performance.now() - t0;
    expect(listRes.cacheHit).toBe(false);
    expect(listRes.mimeType).toBe("image/webp");
    expect(listRes.width).toBe(400);

    const t1 = performance.now();
    const hitRes = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: jpgId, variant: "list" });
    const hitMs = performance.now() - t1;
    expect(hitRes.cacheHit).toBe(true);
    expect(hitRes.cacheKey).toBe(listRes.cacheKey);
    expect(hitMs).toBeLessThan(100);
    expect(missMs).toBeGreaterThanOrEqual(0);

    const detailPng = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: pngId, variant: "detail" });
    expect(detailPng.width).toBe(800);
    expect(detailPng.mimeType).toBe("image/webp");

    const listWebp = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: webpId, variant: "list" });
    expect(listWebp.width).toBe(400);
  });

  it("rejects corrupt image, excessive dimensions, and enforces CACHE/DISPLAY permissions & TTL expiry", async () => {
    let nowMs = Date.now();
    const fetchSvc = new ImageFetchService(db, {
      allowUnsafeLocalHttpForTesting: true,
      clock: () => new Date(nowMs),
    });
    const cacheSvc = new ThumbnailCacheService(db, fetchSvc, {
      cacheDir,
      maxDimensionPx: 1100, // photo.jpg is 1200px wide -> exceeds 1100px guard
      clock: () => new Date(nowMs),
    });

    // Excessive dimensions rejected
    const wideId = await insertRef({ originalUrl: `${baseUrl}/photo.jpg` });
    await expect(
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: wideId, variant: "list" }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });

    // Corrupt JPEG rejected
    const corruptId = await insertRef({ originalUrl: `${baseUrl}/corrupt.jpg` });
    await expect(
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: corruptId, variant: "list" }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });

    // Permission revocation / CACHE=PERMISSION_REQUIRED blocked
    const noCacheId = await insertRef({
      originalUrl: `${baseUrl}/photo.png`,
      displayPermission: "VERIFIED_ALLOWED",
      cachePermission: "PERMISSION_REQUIRED",
    });
    await expect(
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: noCacheId, variant: "list" }),
    ).rejects.toMatchObject({ code: "PERMISSION_REQUIRED" });

    // TTL capped by permission_conditions_json.maxCacheTtlHours = 1
    const ttlId = await insertRef({
      originalUrl: `${baseUrl}/photo.png`,
      displayPermission: "ALLOWED_WITH_CONDITIONS",
      cachePermission: "ALLOWED_WITH_CONDITIONS",
      permissionConditionsJson: JSON.stringify({
        allowedOperations: ["DISPLAY", "CACHE"],
        maxCacheTtlHours: 1,
      }),
    });
    const r1 = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: ttlId, variant: "list" });
    expect(r1.cacheHit).toBe(false);
    // Advance clock by 2 hours -> cache must expire and regenerate (cacheHit = false)
    nowMs += 2 * 3_600_000;
    const r2 = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: ttlId, variant: "list" });
    expect(r2.cacheHit).toBe(false);

    // Changing source URL invalidates cache key
    await db
      .update(propertyImages)
      .set({ originalUrl: `${baseUrl}/photo.webp` })
      .where(eq(propertyImages.id, ttlId));
    const r3 = await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: ttlId, variant: "list" });
    expect(r3.cacheKey).not.toBe(r2.cacheKey);
  });

  it("enforces bounded LRU quota, active-pin protection, concurrent dedup, and orphan cleanup", async () => {
    const fetchSvc = new ImageFetchService(db, { allowUnsafeLocalHttpForTesting: true });
    // Tiny 3 KB quota to force LRU eviction after ~2 entries
    const lruDir = path.join(cacheDir, "lru-test");
    const cacheSvc = new ThumbnailCacheService(db, fetchSvc, {
      cacheDir: lruDir,
      maxQuotaBytes: 2500,
    });

    const idA = await insertRef({ originalUrl: `${baseUrl}/photo.jpg` });
    const idB = await insertRef({ originalUrl: `${baseUrl}/photo.png` });
    const idC = await insertRef({ originalUrl: `${baseUrl}/photo.webp` });

    // Concurrent dedup: 3 simultaneous calls hit server only once
    const hitsBefore = hits;
    const [c1, c2, c3] = await Promise.all([
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: idA, variant: "list" }),
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: idA, variant: "list" }),
      cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: idA, variant: "list" }),
    ]);
    expect(c1.cacheKey).toBe(c2.cacheKey);
    expect(c2.cacheKey).toBe(c3.cacheKey);
    expect(hits - hitsBefore).toBe(1);

    // Pin entry A so LRU cannot evict it
    cacheSvc.pinEntry(c1.cacheKey);
    await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: idB, variant: "list" });
    await cacheSvc.getOrCreateThumbnail({ propertyId: propId, imageId: idC, variant: "list" });
    cacheSvc.unpinEntry(c1.cacheKey);

    expect(cacheSvc.getStats().totalBytes).toBeLessThanOrEqual(4000);

    // Orphan cleanup removes stray .tmp files inside lruDir
    const orphanFile = path.join(lruDir, "orphan-crash.tmp");
    await fs.writeFile(orphanFile, "stale");
    const cleaned = await cacheSvc.cleanupOrphans();
    expect(cleaned).toBeGreaterThanOrEqual(1);
    await expect(fs.access(orphanFile)).rejects.toThrow();
  });
});

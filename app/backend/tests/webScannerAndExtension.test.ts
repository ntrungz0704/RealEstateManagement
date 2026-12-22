import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { BatdongsanAdapter } from "../src/modules/collection/batdongsan.adapter.js";

describe("WP-WEB-01C & WP-EXT-01/02 — BatdongsanAdapter, Extension Ingest & Manifest V3 Security", () => {
  const bdsAdapter = new BatdongsanAdapter();

  it("BatdongsanAdapter recognizes valid HTTPS batdongsan.com.vn URLs and rejects lookalikes/HTTP", () => {
    expect(
      bdsAdapter.canHandle(
        new URL(
          "https://batdongsan.com.vn/ban-nha-rieng-duong-hong-bang-pr46660105",
        ),
      ),
    ).toBe(true);
    expect(
      bdsAdapter.canHandle(new URL("https://www.batdongsan.com.vn/ban-abc-pr1")),
    ).toBe(true);
    expect(
      bdsAdapter.canHandle(new URL("http://batdongsan.com.vn/ban-abc-pr1")),
    ).toBe(false);
    expect(
      bdsAdapter.canHandle(new URL("https://batdongsan.com.vn.evil.com/pr1")),
    ).toBe(false);
  });

  it("BatdongsanAdapter extracts listing ID, title, price, area, address, and filters non-property images", () => {
    const html = `<!doctype html><html><body>
      <h1 class="re__pr-title">Bán nhà 3 tầng chính chủ 100A Hồng Bàng Q11</h1>
      <span class="re__pr-short-description">Đường Hồng Bàng, Phường Minh Phụng, TP Hồ Chí Minh</span>
      <div class="re__pr-short-info-item"><span class="title">Mức giá</span><span class="value">8,5 tỷ</span></div>
      <div class="re__pr-short-info-item"><span class="title">Diện tích</span><span class="value">52 m²</span></div>
      <img data-src="https://file4.batdongsan.com.vn/2026/12/img1.jpg" />
      <img src="https://file4.batdongsan.com.vn/logo.png" />
      <img src="http://insecure.batdongsan.com.vn/img2.jpg" />
    </body></html>`;

    const url = new URL(
      "https://batdongsan.com.vn/ban-nha-rieng-duong-hong-bang-phuong-minh-phung-tp-ho-chi-minh/3-tang-chinh-chu-100a-q11-cu-o-to-vao-tan-au-ngo-pr46660105",
    );
    const extracted = bdsAdapter.extract(html, url);

    expect(extracted.adapterId).toBe("batdongsan-v1");
    expect(extracted.sourceListingId.value).toBe("46660105");
    expect(extracted.title.value).toBe("Bán nhà 3 tầng chính chủ 100A Hồng Bàng Q11");
    expect(extracted.priceRaw.value).toBe("8,5 tỷ");
    expect(extracted.areaRaw.value).toBe("52 m²");
    expect(extracted.transactionTypeRaw.value).toBe("SALE");
    expect(extracted.contactPhoneRaw.value).toBeNull();
    expect(extracted.imageUrls).toEqual([
      "https://file4.batdongsan.com.vn/2026/12/img1.jpg",
    ]);
  });

  it("Manifest V3 extension enforces minimal permissions (no cookies, history, or <all_urls>)", () => {
    const manifestPath = path.resolve(
      import.meta.dirname,
      "..",
      "..",
      "extension",
      "manifest.json",
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      manifest_version: number;
      permissions: string[];
      host_permissions: string[];
    };
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(["activeTab", "scripting"]);
    expect(manifest.permissions).not.toContain("cookies");
    expect(manifest.permissions).not.toContain("history");
    expect(manifest.host_permissions).not.toContain("<all_urls>");
  });

  it("POST /api/v1/collection/extension-ingest enforces auth, origin check, SSRF validation, and Canonical Ingestion", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-ext-ingest-"));
    const dbPath = path.join(tmpDir, "ext.sqlite");
    const env = {
      ...loadEnv(),
      NODE_ENV: "test" as const,
      DATABASE_PATH: dbPath,
      ADMIN_PASSWORD: "TestPassword123!",
    };
    const built = await buildApp({ env, logger: false });

    try {
      // 1. Unauthenticated -> 401
      const unauth = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(unauth.statusCode).toBe(401);

      // Setup admin account to get session cookie on fresh isolated SQLite
      const setupRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: {
          username: "admin",
          password: "ValidPassword123!",
        },
      });
      const rawCookie = setupRes.headers["set-cookie"];
      const cookie = (
        Array.isArray(rawCookie) ? rawCookie[0] : (rawCookie ?? "")
      ).split(";")[0]!;
      expect(setupRes.statusCode).toBe(201);

      // 2. Disallowed cross-origin -> 403 FORBIDDEN_ORIGIN
      const badOrigin = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "https://evil.example.com" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(badOrigin.statusCode).toBe(403);
      expect(badOrigin.json().error.code).toBe("FORBIDDEN_ORIGIN");

      // 3. Valid chrome-extension origin -> 200 through Canonical Ingestion
      const okRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl:
            "https://batdongsan.com.vn/ban-nha-rieng-duong-hong-bang-pr46660105",
          adapterId: "batdongsan-ext-v1",
          adapterName: "Batdongsan.com.vn (Extension)",
          extracted: {
            sourceListingId: "46660105",
            title: "Bán nhà 3 tầng chính chủ 100A Hồng Bàng",
            priceRaw: "8,5 tỷ",
            areaRaw: "52 m²",
            transactionTypeRaw: "Bán",
            imageUrls: [
              "https://file4.batdongsan.com.vn/2026/12/img1.jpg",
              "http://insecure.example.com/bad.jpg",
            ],
          },
        },
      });
      expect(okRes.statusCode).toBe(200);
      const body = okRes.json();
      expect(body.ok).toBe(true);
      expect(body.data.adapterId).toBe("batdongsan-ext-v1");
      expect(body.data.normalized.title).toBe(
        "Bán nhà 3 tầng chính chủ 100A Hồng Bàng",
      );
      expect(body.data.normalized.imageUrls).toEqual([
        "https://file4.batdongsan.com.vn/2026/12/img1.jpg",
      ]);
      expect(body.data.duplicate.classification).toBe("LOW");
    } finally {
      await built.app.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite handle release delay
      }
    }
  });
});

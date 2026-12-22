import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { BatdongsanAdapter } from "../src/modules/collection/batdongsan.adapter.js";
import { buildScanExportWorkbook } from "../src/modules/collection/scanExport.service.js";
import {
  parseImportFile,
  suggestColumnMappings,
} from "../src/modules/import/import.parser.js";
import { normalizePriceVnd } from "../src/modules/import/import.normalizer.js";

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
    expect(manifest.permissions).toEqual(["activeTab", "scripting", "storage"]);
    expect(manifest.permissions).not.toContain("cookies");
    expect(manifest.permissions).not.toContain("history");
    expect(manifest.host_permissions).not.toContain("<all_urls>");
    const extDir = path.dirname(manifestPath);
    for (const size of ["16", "48", "128"]) {
      expect(fs.existsSync(path.join(extDir, "icons", `icon${size}.png`))).toBe(true);
    }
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
    const prevAllow = process.env.ALLOWED_EXTENSION_IDS;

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

      // 2a. Missing Origin -> 403 FORBIDDEN_ORIGIN (fail closed)
      const missingOrigin = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(missingOrigin.statusCode).toBe(403);
      expect(missingOrigin.json().error.code).toBe("FORBIDDEN_ORIGIN");

      // 2b. Malformed Origin -> 403 FORBIDDEN_ORIGIN
      const malformedOrigin = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "not-a-valid-origin" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(malformedOrigin.statusCode).toBe(403);

      // 2c. Missing ALLOWED_EXTENSION_IDS -> fail closed for chrome-extension://
      delete process.env.ALLOWED_EXTENSION_IDS;
      const noAllowlist = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(noAllowlist.statusCode).toBe(403);

      // 2d. Empty ALLOWED_EXTENSION_IDS -> fail closed
      process.env.ALLOWED_EXTENSION_IDS = "   ";
      const emptyAllowlist = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(emptyAllowlist.statusCode).toBe(403);

      // Register one exact extension ID
      process.env.ALLOWED_EXTENSION_IDS = "abcdefghijklmnop";

      // 2e. Unknown Chrome & Mozilla Extension IDs -> 403
      const unknownChrome = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://zzzzzzzzzzzzzzzz" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(unknownChrome.statusCode).toBe(403);

      const unknownMoz = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "moz-extension://zzzzzzzzzzzzzzzz" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(unknownMoz.statusCode).toBe(403);

      // 2f. Wrong local origin (port 9999) & external origin -> 403
      const wrongLocal = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "http://localhost:9999" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Test" },
        },
      });
      expect(wrongLocal.statusCode).toBe(403);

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

      // 2g. Exact allowed local origin (http://localhost:5173) -> 200
      const okLocal = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "http://localhost:5173" },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt (Extension)",
          extracted: { title: "Local Origin Test" },
        },
      });
      expect(okLocal.statusCode).toBe(200);

      // 3. Valid registered chrome-extension origin -> 200 through Canonical Ingestion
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

      // 3b. Complete Extension Business Workflow: confirm-create -> idempotent replay -> confirm-link (no overwrite)
      const idempKey = "ext-e2e-key-001";
      const createRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl:
            "https://batdongsan.com.vn/ban-nha-rieng-duong-hong-bang-pr46660105",
          title: body.data.normalized.title,
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: body.data.normalized.priceVnd,
          areaSqm: body.data.normalized.areaSqm,
          approvedImageUrls: body.data.normalized.imageUrls,
          idempotencyKey: idempKey,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json().data;
      expect(created.propertyId).toBeTruthy();
      expect(created.propertyCode).toMatch(/^BDS-/);

      // Repeat confirmation with same idempotencyKey -> idempotent replay, no duplicate property
      const replayRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl:
            "https://batdongsan.com.vn/ban-nha-rieng-duong-hong-bang-pr46660105",
          title: body.data.normalized.title,
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: body.data.normalized.priceVnd,
          areaSqm: body.data.normalized.areaSqm,
          approvedImageUrls: body.data.normalized.imageUrls,
          idempotencyKey: idempKey,
        },
      });
      expect(replayRes.statusCode).toBe(200);
      expect(replayRes.json().data.idempotentReplay).toBe(true);
      expect(replayRes.json().data.propertyId).toBe(created.propertyId);

      // Confirm-link another source URL to existing property without overwriting title
      const linkRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-link",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl: "https://www.nhatot.com/mua-ban-nha-dat/999888.htm",
          propertyId: created.propertyId,
          idempotencyKey: "ext-e2e-link-001",
        },
      });
      expect(linkRes.statusCode).toBe(201);
      expect(linkRes.json().data.propertyId).toBe(created.propertyId);

      // 4. Adapter/hostname mismatch -> 400 ADAPTER_HOST_MISMATCH
      const mismatchRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl: "https://batdongsan.com.vn/ban-nha-pr123",
          adapterId: "nhatot-ext-v1",
          adapterName: "Spoofed Adapter",
          extracted: { title: "Mismatch Test" },
        },
      });
      expect(mismatchRes.statusCode).toBe(400);
      expect(mismatchRes.json().error.code).toBe("ADAPTER_HOST_MISMATCH");

      // 5. Unknown adapter -> 400 UNSUPPORTED_WEBSITE
      const unsupportedRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: { cookie, origin: "chrome-extension://abcdefghijklmnop" },
        payload: {
          sourceUrl: "https://example.com/listing",
          adapterId: "unknown-adapter-v1",
          adapterName: "Unknown",
          extracted: { title: "Unknown Test" },
        },
      });
      expect(unsupportedRes.statusCode).toBe(400);
      expect(unsupportedRes.json().error.code).toBe("UNSUPPORTED_WEBSITE");

      // 6. OD-AUTH-EXT-01: Extension Bearer login, valid Bearer ingest, malformed Bearer 401, logout revocation
      const badExtLogin = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/extension-login",
        headers: { origin: "chrome-extension://zzzzzzzzzzzzzzzz" },
        payload: { username: "admin", password: "ValidPassword123!" },
      });
      expect(badExtLogin.statusCode).toBe(403);

      const extLogin = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/extension-login",
        headers: { origin: "chrome-extension://abcdefghijklmnop" },
        payload: { username: "admin", password: "ValidPassword123!" },
      });
      expect(extLogin.statusCode).toBe(200);
      const bearerToken = extLogin.json().data.token as string;
      expect(bearerToken).toBeTruthy();

      // Malformed / unsupported auth scheme -> 401
      const badScheme = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: {
          authorization: "Basic dGVzdDp0ZXN0",
          origin: "chrome-extension://abcdefghijklmnop",
        },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt",
          extracted: { title: "Bad Scheme" },
        },
      });
      expect(badScheme.statusCode).toBe(401);

      // Valid Bearer token -> 200
      const bearerOk = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: {
          authorization: `Bearer ${bearerToken}`,
          origin: "chrome-extension://abcdefghijklmnop",
        },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt",
          extracted: { title: "Bearer Auth OK" },
        },
      });
      expect(bearerOk.statusCode).toBe(200);

      // Logout revokes Bearer token -> subsequent request returns 401
      await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/logout",
        headers: { authorization: `Bearer ${bearerToken}` },
      });
      const revokedRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/extension-ingest",
        headers: {
          authorization: `Bearer ${bearerToken}`,
          origin: "chrome-extension://abcdefghijklmnop",
        },
        payload: {
          sourceUrl: "https://www.nhatot.com/123.htm",
          adapterId: "nhatot-ext-v1",
          adapterName: "Nhà Tốt",
          extracted: { title: "Revoked" },
        },
      });
      expect(revokedRes.statusCode).toBe(401);
    } finally {
      if (prevAllow === undefined) {
        delete process.env.ALLOWED_EXTENSION_IDS;
      } else {
        process.env.ALLOWED_EXTENSION_IDS = prevAllow;
      }
      await built.app.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite handle release delay
      }
    }
  });

  it("validates price normalization across Vietnamese, numeric, ambiguous, empty, and negative values", () => {
    expect(normalizePriceVnd("5 tỷ").value).toBe(5_000_000_000);
    expect(normalizePriceVnd("6500 triệu").value).toBe(6_500_000_000);
    expect(normalizePriceVnd("6,5 tỷ").value).toBe(6_500_000_000);
    expect(normalizePriceVnd("10.5 tỷ").value).toBe(10_500_000_000);
    expect(normalizePriceVnd("6.500.000.000").value).toBe(6_500_000_000);
    expect(normalizePriceVnd("").value).toBeNull();
    expect(normalizePriceVnd("").error).toBeUndefined();
    expect(normalizePriceVnd("-5 tỷ").value).toBeNull();
    expect(normalizePriceVnd("-5 tỷ").error).toBeDefined();
    expect(normalizePriceVnd("Thỏa thuận").value).toBeNull();
    // Ambiguous "6.500" must not fabricate 6.5B VND
    expect(normalizePriceVnd("6.500").value).not.toBe(6_500_000_000);
  });

  it("background.js restricts backend origin to exact local allowlist (cannot send credentials externally)", () => {
    const bgPath = path.resolve(
      import.meta.dirname,
      "..",
      "..",
      "extension",
      "background.js",
    );
    const bgCode = fs.readFileSync(bgPath, "utf8");
    expect(bgCode).toContain("ALLOWED_BACKEND_ORIGINS");
    expect(bgCode).toContain('"http://127.0.0.1:3001"');
    expect(bgCode).toContain('"http://localhost:3001"');
    expect(bgCode).not.toContain("backendOrigin.startsWith(");
  });

  it("sanitizes Excel formula injection in scan export and parses diverse CSV/Excel fixtures safely", async () => {
    const buf = await buildScanExportWorkbook({
      sourceUrl: "https://www.nhatot.com/123.htm",
      title: "=CMD|' /C calc'!A0",
      notes: "+SUM(A1:A10)",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Properties")!;
    expect(ws.getRow(2).getCell(1).value).toBe("'=CMD|' /C calc'!A0");

    // CSV with quoted commas, Vietnamese text, and unaccented/English headers
    const csv = [
      'Tieu de,Gia ban,Dien tich,Dia chi,Link anh',
      '"Nhà phố 5 tầng, hẻm xe hơi, Tân Bình",10.5 tỷ,65 m2,"64A Út Tịch, P.4, Tân Bình","https://cdn.example.com/a.jpg"',
    ].join("\n");
    const parsed = await parseImportFile("mixed.csv", Buffer.from(csv, "utf8"));
    expect(parsed.rows.length).toBe(1);
    const mappings = suggestColumnMappings(parsed.headers);
    expect(mappings["Tieu de"]).toBe("title");
    expect(mappings["Gia ban"]).toBe("priceVnd");
    expect(mappings["Dien tich"]).toBe("areaSqm");
    expect(mappings["Link anh"]).toBe("imageUrls");

    // Malformed workbook must fail cleanly
    await expect(
      parseImportFile("corrupt.xlsx", Buffer.from("not-a-valid-zip-xlsx")),
    ).rejects.toThrow();

    // Multi-sheet workbook & non-first-row header auto-detection (header on row 4)
    const multiWb = new ExcelJS.Workbook();
    multiWb.addWorksheet("EmptyIntro");
    const dataSheet = multiWb.addWorksheet("DanhSachBDS");
    dataSheet.addRow(["BÁO CÁO KHO HÀNG THÁNG 12"]);
    dataSheet.addRow([]);
    dataSheet.addRow(["Ghi chú: Dữ liệu nội bộ"]);
    dataSheet.addRow(["Tiêu đề", "Giá bán", "Diện tích", "Địa chỉ"]);
    dataSheet.addRow(["Nhà phố 4 tầng Cộng Hòa", "9.2 tỷ", "60 m2", "123 Cộng Hòa"]);
    const multiBuf = Buffer.from(await multiWb.xlsx.writeBuffer());

    const parsedMulti = await parseImportFile("multi-sheet.xlsx", multiBuf, {
      sheetName: "DanhSachBDS",
    });
    expect(parsedMulti.selectedSheet).toBe("DanhSachBDS");
    expect(parsedMulti.availableSheets?.map((s) => s.name)).toEqual([
      "EmptyIntro",
      "DanhSachBDS",
    ]);
    expect(parsedMulti.detectedHeaderRow).toBe(4);
    expect(parsedMulti.rows).toHaveLength(1);
    expect(parsedMulti.rows[0]?.raw["Tiêu đề"]).toBe("Nhà phố 4 tầng Cộng Hòa");
  });
});

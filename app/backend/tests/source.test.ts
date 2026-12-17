import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { applySourceMigrations } from "../src/core/db/migrate.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-003 Source Profile CRUD", () => {
  let built: BuiltApp | undefined;

  async function makeAuthenticatedApp(
    dbPath = ":memory:",
  ): Promise<{ app: BuiltApp; cookie: string }> {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: dbPath,
    });
    const app = await buildApp({ env, logger: false });
    const setupRes = await app.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    return { app, cookie: extractCookie(setupRes.headers["set-cookie"]) };
  }

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
  });

  it("rejects unauthenticated requests across all source endpoints with 401", async () => {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
    });
    built = await buildApp({ env, logger: false });

    const endpoints: Array<{
      method: "GET" | "POST" | "PATCH" | "DELETE";
      url: string;
    }> = [
      { method: "GET", url: "/api/v1/sources" },
      {
        method: "GET",
        url: "/api/v1/sources/00000000-0000-4000-8000-000000000001",
      },
      { method: "POST", url: "/api/v1/sources" },
      {
        method: "PATCH",
        url: "/api/v1/sources/00000000-0000-4000-8000-000000000001",
      },
      {
        method: "DELETE",
        url: "/api/v1/sources/00000000-0000-4000-8000-000000000001",
      },
    ];

    for (const ep of endpoints) {
      const res = await built.app.inject({ method: ep.method, url: ep.url });
      expect(res.statusCode).toBe(401);
    }
  });

  it("supports empty list, create, validation, detail, 404, update, and soft delete", async () => {
    const { app, cookie } = await makeAuthenticatedApp();
    built = app;

    // Empty list initially
    const emptyRes = await app.app.inject({
      method: "GET",
      url: "/api/v1/sources",
      headers: { cookie },
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.json()).toEqual({ data: [], meta: { total: 0 } });

    // Invalid create (missing name, invalid trustScore)
    const invalidCreate = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "   ", trustScore: 7 },
    });
    expect(invalidCreate.statusCode).toBe(400);

    // Valid create
    const createRes = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "Môi giới Anh Tuấn Q7",
        sourceType: "BROKER",
        trustScore: 4,
        notes: "Nguồn nhà phố Quận 7",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data;
    expect(created.name).toBe("Môi giới Anh Tuấn Q7");
    expect(created.sourceType).toBe("BROKER");
    expect(created.trustScore).toBe(4);
    expect(created.isActive).toBe(true);
    expect(created.deletedAt).toBeNull();

    // Detail retrieval
    const detailRes = await app.app.inject({
      method: "GET",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().data.id).toBe(created.id);

    // Unknown ID returns 404
    const notFoundRes = await app.app.inject({
      method: "GET",
      url: "/api/v1/sources/00000000-0000-4000-8000-000000000099",
      headers: { cookie },
    });
    expect(notFoundRes.statusCode).toBe(404);

    // Invalid update rejected
    const invalidUpdate = await app.app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
      payload: { trustScore: 0 },
    });
    expect(invalidUpdate.statusCode).toBe(400);

    // Valid update
    const updateRes = await app.app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
      payload: { trustScore: 5, isActive: false },
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().data.trustScore).toBe(5);
    expect(updateRes.json().data.isActive).toBe(false);

    // Soft delete
    const deleteRes = await app.app.inject({
      method: "DELETE",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
    });
    expect(deleteRes.statusCode).toBe(200);
    expect(deleteRes.json().data.deletedAt).toBeTruthy();

    // Soft-deleted record is excluded from list & detail, but preserved in DB
    const afterList = await app.app.inject({
      method: "GET",
      url: "/api/v1/sources",
      headers: { cookie },
    });
    expect(afterList.json().data).toEqual([]);

    const afterDetail = await app.app.inject({
      method: "GET",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
    });
    expect(afterDetail.statusCode).toBe(404);

    const rawRow = await app.dbConn.client.execute({
      sql: "SELECT id, deleted_at FROM property_sources WHERE id = ?",
      args: [created.id],
    });
    expect(rawRow.rows.length).toBe(1);
    expect(rawRow.rows[0]?.deleted_at).toBeTruthy();
  });

  it("persists Source Profiles across database close and reopen", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "re-pbi003-"));
    const dbPath = path.join(tmpDir, "sources.sqlite");

    try {
      const { app: app1, cookie } = await makeAuthenticatedApp(dbPath);
      const createRes = await app1.app.inject({
        method: "POST",
        url: "/api/v1/sources",
        headers: { cookie },
        payload: {
          name: "BatDongSan.com.vn",
          sourceType: "WEBSITE",
          trustScore: 4,
        },
      });
      expect(createRes.statusCode).toBe(201);
      await app1.app.close();

      // Reopen same DB file and login
      const env = loadEnv({
        ...process.env,
        NODE_ENV: "test",
        DATABASE_PATH: dbPath,
      });
      const app2 = await buildApp({ env, logger: false });
      const loginRes = await app2.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "admin", password: "ValidPassword123!" },
      });
      const cookie2 = extractCookie(loginRes.headers["set-cookie"]);

      const listRes = await app2.app.inject({
        method: "GET",
        url: "/api/v1/sources",
        headers: { cookie: cookie2 },
      });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().data.length).toBe(1);
      expect(listRes.json().data[0].name).toBe("BatDongSan.com.vn");
      await app2.app.close();
    } finally {
      try {
        fs.rmSync(tmpDir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Known Windows @libsql/client file-handle limitation
      }
    }
  });

  it("DEF-PBI003-01: enforces case-insensitive trimmed unique name among active sources and allows reuse after soft delete", async () => {
    const { app, cookie } = await makeAuthenticatedApp();
    built = app;

    // 1. Create first source
    const res1 = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "Môi giới Anh Tuấn",
        sourceType: "BROKER",
        trustScore: 4,
      },
    });
    expect(res1.statusCode).toBe(201);
    const src1 = res1.json().data;

    // 2. Duplicate exact name -> 409 SOURCE_NAME_ALREADY_EXISTS
    const dupExact = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "Môi giới Anh Tuấn",
        sourceType: "MANUAL",
        trustScore: 3,
      },
    });
    expect(dupExact.statusCode).toBe(409);
    expect(dupExact.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");

    // 3. Duplicate differing only by case & surrounding whitespace -> 409
    const dupCaseSpace = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "  môi giới anh tuấn  ",
        sourceType: "MANUAL",
        trustScore: 3,
      },
    });
    expect(dupCaseSpace.statusCode).toBe(409);
    expect(dupCaseSpace.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");

    // 4. Create second distinct source
    const res2 = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "BatDongSan.com.vn",
        sourceType: "WEBSITE",
        trustScore: 4,
      },
    });
    expect(res2.statusCode).toBe(201);
    const src2 = res2.json().data;

    // 5. Updating src2 to src1's name -> 409, and src2 remains unchanged
    const updateDup = await app.app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${src2.id}`,
      headers: { cookie },
      payload: { name: "  MÔI GIỚI ANH TUẤN " },
    });
    expect(updateDup.statusCode).toBe(409);
    expect(updateDup.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");

    const checkSrc2 = await app.app.inject({
      method: "GET",
      url: `/api/v1/sources/${src2.id}`,
      headers: { cookie },
    });
    expect(checkSrc2.json().data.name).toBe("BatDongSan.com.vn");

    // 6. Updating src1 without changing its own name -> 200
    const updateSelf = await app.app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${src1.id}`,
      headers: { cookie },
      payload: { name: "Môi giới Anh Tuấn", trustScore: 5 },
    });
    expect(updateSelf.statusCode).toBe(200);
    expect(updateSelf.json().data.trustScore).toBe(5);

    // 7. Soft-delete src1, then reuse its name for a new source -> 201
    const del1 = await app.app.inject({
      method: "DELETE",
      url: `/api/v1/sources/${src1.id}`,
      headers: { cookie },
    });
    expect(del1.statusCode).toBe(200);

    const reuseRes = await app.app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: {
        name: "Môi giới Anh Tuấn",
        sourceType: "BROKER",
        trustScore: 5,
      },
    });
    expect(reuseRes.statusCode).toBe(201);
  });
});

describe("DEF-PBI003-03 Unicode Case-Insensitive Source Name Normalization", () => {
  let built: BuiltApp | undefined;
  const tempDirs: string[] = [];

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Ignore Windows file-handle cleanup EPERM
      }
    }
  });

  async function setupAuthenticatedApp() {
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
    const cookie = extractCookie(setupRes.headers["set-cookie"]);
    return { app: built.app, cookie };
  }

  it("A: rejects Vietnamese uppercase/lowercase duplicates in both insertion orders", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Môi Giới Anh Tuấn" },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "môi giới anh tuấn" },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");

    // Reverse order with another name
    const third = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "nguồn hàng quận 7" },
    });
    expect(third.statusCode).toBe(201);

    const fourth = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "NGUỒN HÀNG QUẬN 7" },
    });
    expect(fourth.statusCode).toBe(409);
    expect(fourth.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("B: rejects Vietnamese Đ/đ case-insensitive duplicates", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Đất Xanh Miền Nam" },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "đất xanh miền nam" },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("C: rejects NFC vs NFD Unicode equivalent duplicates", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const nfcName = "Hòa Bình".normalize("NFC");
    const nfdName = "Hòa Bình".normalize("NFD");

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: nfcName },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: nfdName },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("D: rejects ASCII case and surrounding whitespace duplicates", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "  Vinhomes  " },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "vinhomes" },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("E: allows updating own name casing while rejecting conflict with another source", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const s1 = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Đất Xanh" },
    });
    expect(s1.statusCode).toBe(201);
    const id1 = s1.json().data.id;

    const s2 = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Phú Mỹ Hưng" },
    });
    expect(s2.statusCode).toBe(201);

    // Update self with different casing succeeds
    const selfUpdate = await app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${id1}`,
      headers: { cookie },
      payload: { name: "đất xanh" },
    });
    expect(selfUpdate.statusCode).toBe(200);

    // Update to conflict with s2 fails
    const conflictUpdate = await app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${id1}`,
      headers: { cookie },
      payload: { name: "phú mỹ hưng" },
    });
    expect(conflictUpdate.statusCode).toBe(409);
    expect(conflictUpdate.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("F: allows reusing a Unicode-equivalent name after soft-delete", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Đất Xanh" },
    });
    expect(first.statusCode).toBe(201);
    const id1 = first.json().data.id;

    const del = await app.inject({
      method: "DELETE",
      url: `/api/v1/sources/${id1}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(200);

    const reuse = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "đất xanh" },
    });
    expect(reuse.statusCode).toBe(201);
  });

  it("G: enforces DB-level uniqueness under concurrent Unicode-equivalent creation", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const [res1, res2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/v1/sources",
        headers: { cookie },
        payload: { name: "Đất Xanh Đồng Thời" },
      }),
      app.inject({
        method: "POST",
        url: "/api/v1/sources",
        headers: { cookie },
        payload: { name: "đất xanh đồng thời" },
      }),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    const failed = res1.statusCode === 409 ? res1 : res2;
    expect(failed.json().error.code).toBe("SOURCE_NAME_ALREADY_EXISTS");
  });

  it("H: migrates existing DBs, backfills normalized_name, is idempotent, and fails explicitly on collisions", async () => {
    // H1 & H2: Existing DB with old LOWER(TRIM(name)) index and no normalized_name column
    const dir1 = fs.mkdtempSync(path.join(os.tmpdir(), "rem-mig-ok-"));
    tempDirs.push(dir1);
    const dbPath1 = path.join(dir1, "test.db");
    const client1 = createClient({ url: `file:${dbPath1}` });

    await client1.execute(`
      CREATE TABLE property_sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'MANUAL',
        trust_score INTEGER NOT NULL DEFAULT 3,
        is_active INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    await client1.execute(`
      CREATE UNIQUE INDEX idx_property_sources_unique_active_name
      ON property_sources(LOWER(TRIM(name)))
      WHERE deleted_at IS NULL
    `);
    await client1.execute({
      sql: `INSERT INTO property_sources (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      args: [
        "s1",
        "  Đất Xanh  ",
        "2026-01-01T00:00:00.000Z",
        "2026-01-01T00:00:00.000Z",
      ],
    });

    await applySourceMigrations(client1);
    // Run a second time to verify idempotency
    await applySourceMigrations(client1);

    const row1 = await client1.execute(
      `SELECT normalized_name FROM property_sources WHERE id = 's1'`,
    );
    expect(row1.rows[0].normalized_name).toBe("đất xanh");

    const idx1 = await client1.execute(
      `SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_property_sources_unique_active_name'`,
    );
    expect(String(idx1.rows[0].sql)).toContain("normalized_name");
    client1.close();

    // H3: Existing DB with pre-existing Unicode collision fails explicitly without modifying rows
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "rem-mig-col-"));
    tempDirs.push(dir2);
    const dbPath2 = path.join(dir2, "test.db");
    const client2 = createClient({ url: `file:${dbPath2}` });

    await client2.execute(`
      CREATE TABLE property_sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'MANUAL',
        trust_score INTEGER NOT NULL DEFAULT 3,
        is_active INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    await client2.execute({
      sql: `INSERT INTO property_sources (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      args: [
        "c1",
        "Đất Xanh",
        "2026-01-01T00:00:00.000Z",
        "2026-01-01T00:00:00.000Z",
      ],
    });
    await client2.execute({
      sql: `INSERT INTO property_sources (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      args: [
        "c2",
        "đất xanh",
        "2026-01-01T00:00:00.000Z",
        "2026-01-01T00:00:00.000Z",
      ],
    });

    await expect(applySourceMigrations(client2)).rejects.toThrow(
      /collisions detected/i,
    );
    const countRes = await client2.execute(
      `SELECT COUNT(*) AS cnt FROM property_sources`,
    );
    expect(Number(countRes.rows[0].cnt)).toBe(2);
    const schemaCheck = await client2.execute(
      `PRAGMA table_info(property_sources)`,
    );
    expect(
      schemaCheck.rows.some((r) => String(r.name) === "normalized_name"),
    ).toBe(false);
    client2.close();
  });

  it("DEF-01: excludes normalizedName from all public Source Profile API responses", async () => {
    const { app, cookie } = await setupAuthenticatedApp();

    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/sources",
      headers: { cookie },
      payload: { name: "Đất Xanh" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data;
    expect("normalizedName" in created).toBe(false);
    expect("normalized_name" in created).toBe(false);

    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/sources",
      headers: { cookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.length).toBe(1);
    expect("normalizedName" in listRes.json().data[0]).toBe(false);

    const detailRes = await app.inject({
      method: "GET",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
    });
    expect(detailRes.statusCode).toBe(200);
    expect("normalizedName" in detailRes.json().data).toBe(false);

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/sources/${created.id}`,
      headers: { cookie },
      payload: { notes: "Updated" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect("normalizedName" in patchRes.json().data).toBe(false);
  });
});

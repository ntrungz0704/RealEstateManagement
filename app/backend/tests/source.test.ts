import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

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

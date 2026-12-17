import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("PBI-002 Global Search API Shell", () => {
  let built: BuiltApp;

  beforeAll(async () => {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
    });
    built = await buildApp({ env, logger: false });
  });

  afterAll(async () => {
    await built.app.close();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/search?q=nha+pho",
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns empty structured search results when authenticated", async () => {
    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    const cookie = extractCookie(setupRes.headers["set-cookie"]);

    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/search?q=quan+7",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      data: {
        query: "quan 7",
        properties: [],
        customers: [],
        sources: [],
      },
    });
  });
});

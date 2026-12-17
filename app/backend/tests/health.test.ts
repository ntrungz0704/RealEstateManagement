import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  normalizeRelativePath,
  resolveSafePath,
} from "../src/core/utils/pathSafety.js";

describe("Wave 0 Backend Scaffolding", () => {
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

  it("GET /api/v1/health returns ok with SQLite foreign_keys and FTS5 enabled", async () => {
    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/health",
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.status).toBe("ok");
    expect(body.data.wave).toBe("wave-0-scaffolding");
    expect(body.data.database.ok).toBe(true);
    expect(body.data.database.foreignKeys).toBe(1);
    expect(body.data.database.fts5Supported).toBe(true);
  });

  it("normalizes Windows paths and blocks path traversal", () => {
    expect(normalizeRelativePath("media\\prop-1\\photo.jpg")).toBe(
      "media/prop-1/photo.jpg",
    );
    expect(() => normalizeRelativePath("../secret.txt")).toThrow();
    expect(() =>
      resolveSafePath("./data", "..\\..\\Windows\\win.ini"),
    ).toThrow();
  });
});

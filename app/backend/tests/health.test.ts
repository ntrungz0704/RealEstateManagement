import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  checkSqliteHealth,
  createSqliteConnection,
} from "../src/core/db/sqlite.js";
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

  it("GET /api/v1/health returns ok for in-memory test DB with foreign_keys and FTS5", async () => {
    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/health",
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.status).toBe("ok");
    expect(body.data.wave).toBe("wave-0-scaffolding");
    expect(body.data.database.ok).toBe(true);
    expect(body.data.database.connected).toBe(true);
    expect(body.data.database.isInMemory).toBe(true);
    expect(body.data.database.foreignKeys).toBe(1);
    expect(body.data.database.busyTimeoutMs).toBe(5000);
    expect(body.data.database.fts5Supported).toBe(true);
  });

  it("reports degraded health when required foreign_keys pragma is disabled", async () => {
    await built.dbConn.client.execute("PRAGMA foreign_keys = OFF");
    try {
      const res = await built.app.inject({
        method: "GET",
        url: "/api/v1/health",
      });
      const body = res.json();
      expect(body.data.status).toBe("degraded");
      expect(body.data.database.ok).toBe(false);
      expect(body.data.database.foreignKeys).toBe(0);
    } finally {
      await built.dbConn.client.execute("PRAGMA foreign_keys = ON");
    }
  });

  it("verifies persistent SQLite file WAL, foreign_keys, busy_timeout, FTS5 search, and reopen persistence", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "re-wave0-sqlite-"));
    const dbPath = path.join(tmpDir, "test.sqlite");

    try {
      // 1. Open persistent DB and verify pragmas
      const conn1 = await createSqliteConnection(dbPath, 4321);
      const health1 = await checkSqliteHealth(conn1.client, conn1.isInMemory);
      expect(health1.ok).toBe(true);
      expect(health1.isInMemory).toBe(false);
      expect(health1.journalMode).toBe("wal");
      expect(health1.foreignKeys).toBe(1);
      expect(health1.busyTimeoutMs).toBe(4321);
      expect(health1.fts5Supported).toBe(true);

      // 2. Functional FTS5 virtual table test (Vietnamese text)
      await conn1.client.execute(
        "CREATE VIRTUAL TABLE _fts5_smoke USING fts5(title, content)",
      );
      await conn1.client.execute({
        sql: "INSERT INTO _fts5_smoke (title, content) VALUES (?, ?)",
        args: ["Nhà phố Quận 7", "KDC Tân Quy 80m2 hẻm xe hơi"],
      });
      const search1 = await conn1.client.execute(
        "SELECT title FROM _fts5_smoke WHERE _fts5_smoke MATCH 'Quận'",
      );
      expect(search1.rows.length).toBe(1);
      expect(search1.rows[0]?.title).toBe("Nhà phố Quận 7");

      // 3. Close and reopen same DB file to verify persistence
      conn1.close();

      const conn2 = await createSqliteConnection(dbPath, 4321);
      const search2 = await conn2.client.execute(
        "SELECT title FROM _fts5_smoke WHERE _fts5_smoke MATCH 'Tân'",
      );
      expect(search2.rows.length).toBe(1);
      expect(search2.rows[0]?.title).toBe("Nhà phố Quận 7");
      await conn2.client.execute("PRAGMA wal_checkpoint(TRUNCATE)");
      conn2.close();
    } finally {
      try {
        fs.rmSync(tmpDir, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 50,
        });
      } catch {
        // On Windows, @libsql/client may hold the native file handle until process exit;
        // documented as a known Wave 0 driver limitation in the remediation report.
      }
    }
  });

  it("normalizes Windows paths and blocks lexical path traversal", () => {
    expect(normalizeRelativePath("media\\prop-1\\photo.jpg")).toBe(
      "media/prop-1/photo.jpg",
    );
    expect(() => normalizeRelativePath("../secret.txt")).toThrow();
    expect(() =>
      resolveSafePath("./data", "..\\..\\Windows\\win.ini"),
    ).toThrow();
  });
});

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "shortlist-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore Windows SQLite file lock on temp dir cleanup
      }
    }
  }
});

async function setupAuthCookie(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  await app.inject({
    method: "POST",
    url: "/api/v1/auth/setup",
    payload: { username: "admin", password: "Password123!" },
  });
  const loginRes = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "admin", password: "Password123!" },
  });
  return loginRes.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

describe("WP-07 Shortlist Backend", () => {
  it("enforces authentication (401) across all shortlist endpoints", async () => {
    const dir = createTempDir();
    const { app } = await buildApp({
      env: {
        NODE_ENV: "test",
        DATA_DIR: dir,
        DATABASE_PATH: ":memory:",
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        PORT: 3001,
        HOST: "127.0.0.1",
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
    });
    try {
      const g = await app.inject({ method: "GET", url: "/api/v1/shortlist" });
      expect(g.statusCode).toBe(401);
      const p = await app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        payload: { propertyId: "p1" },
      });
      expect(p.statusCode).toBe(401);
      const pa = await app.inject({
        method: "PATCH",
        url: "/api/v1/shortlist/p1",
        payload: { note: "test" },
      });
      expect(pa.statusCode).toBe(401);
      const d = await app.inject({
        method: "DELETE",
        url: "/api/v1/shortlist/p1",
      });
      expect(d.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("handles CRUD, duplicate 409, note validation, soft-delete retention, restore, availability, and FK", async () => {
    const dir = createTempDir();
    const { app, dbConn } = await buildApp({
      env: {
        NODE_ENV: "test",
        DATA_DIR: dir,
        DATABASE_PATH: ":memory:",
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        PORT: 3001,
        HOST: "127.0.0.1",
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
    });
    try {
      const cookie = await setupAuthCookie(app);
      const now = "2026-12-19T10:00:00.000Z";

      // Empty GET
      const emptyRes = await app.inject({
        method: "GET",
        url: "/api/v1/shortlist",
        headers: { cookie },
      });
      expect(emptyRes.statusCode).toBe(200);
      expect(emptyRes.json()).toEqual({ items: [] });

      // Seed properties
      await dbConn.client.execute({
        sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, price_vnd, area_sqm, created_at, updated_at)
              VALUES (?, ?, ?, 'SALE', 'TOWNHOUSE', 'AVAILABLE', 5000000000, 80, ?, ?)`,
        args: ["p1", "BDS-0001", "Nhà phố Q1", now, now],
      });
      await dbConn.client.execute({
        sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, price_vnd, area_sqm, created_at, updated_at, deleted_at)
              VALUES (?, ?, ?, 'SALE', 'APARTMENT', 'AVAILABLE', 3000000000, 65, ?, ?, ?)`,
        args: ["p_del", "BDS-0002", "Căn hộ đã xóa", now, now, now],
      });

      // POST missing / soft-deleted property -> 404
      const missingPost = await app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: "unknown" },
      });
      expect(missingPost.statusCode).toBe(404);

      const deletedPost = await app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: "p_del" },
      });
      expect(deletedPost.statusCode).toBe(404);

      // POST valid -> 201
      const addRes = await app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: "p1", note: "  Ưu tiên xem cuối tuần  " },
      });
      expect(addRes.statusCode).toBe(201);
      expect(addRes.json().item.note).toBe("Ưu tiên xem cuối tuần");

      // Duplicate POST -> 409 SHORTLIST_ITEM_EXISTS
      const dupRes = await app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: "p1" },
      });
      expect(dupRes.statusCode).toBe(409);
      expect(dupRes.json().error.code).toBe("SHORTLIST_ITEM_EXISTS");

      // PATCH note: 501 chars -> 400
      const tooLongRes = await app.inject({
        method: "PATCH",
        url: "/api/v1/shortlist/p1",
        headers: { cookie },
        payload: { note: "a".repeat(501) },
      });
      expect(tooLongRes.statusCode).toBe(400);
      expect(tooLongRes.json().error.code).toBe("VALIDATION_ERROR");

      // PATCH note: exactly 500 chars -> 200
      const exact500Res = await app.inject({
        method: "PATCH",
        url: "/api/v1/shortlist/p1",
        headers: { cookie },
        payload: { note: "a".repeat(500) },
      });
      expect(exact500Res.statusCode).toBe(200);

      // PATCH note: whitespace -> null
      const clearRes = await app.inject({
        method: "PATCH",
        url: "/api/v1/shortlist/p1",
        headers: { cookie },
        payload: { note: "   " },
      });
      expect(clearRes.statusCode).toBe(200);
      expect(clearRes.json().item.note).toBeNull();

      // Soft-delete p1 -> shortlist item retained with propertyDeleted=true
      await dbConn.client.execute({
        sql: "UPDATE properties SET deleted_at = ?, availability_status = 'SOLD' WHERE id = ?",
        args: [now, "p1"],
      });
      const afterDelGet = await app.inject({
        method: "GET",
        url: "/api/v1/shortlist",
        headers: { cookie },
      });
      expect(afterDelGet.statusCode).toBe(200);
      expect(afterDelGet.json().items).toHaveLength(1);
      expect(afterDelGet.json().items[0].propertyDeleted).toBe(true);
      expect(afterDelGet.json().items[0].propertyMissing).toBe(false);
      expect(afterDelGet.json().items[0].availabilityStatus).toBe("SOLD");

      // Restore p1 -> propertyDeleted=false
      await dbConn.client.execute({
        sql: "UPDATE properties SET deleted_at = NULL WHERE id = ?",
        args: ["p1"],
      });
      const afterRestoreGet = await app.inject({
        method: "GET",
        url: "/api/v1/shortlist",
        headers: { cookie },
      });
      expect(afterRestoreGet.json().items[0].propertyDeleted).toBe(false);

      // FK ON DELETE RESTRICT prevents hard delete of referenced property
      await expect(
        dbConn.client.execute({
          sql: "DELETE FROM properties WHERE id = ?",
          args: ["p1"],
        }),
      ).rejects.toThrow();

      // DELETE shortlist item -> 200 { deleted: true }
      const delRes = await app.inject({
        method: "DELETE",
        url: "/api/v1/shortlist/p1",
        headers: { cookie },
      });
      expect(delRes.statusCode).toBe(200);
      expect(delRes.json()).toEqual({ deleted: true });

      // DELETE missing -> 404
      const delMissing = await app.inject({
        method: "DELETE",
        url: "/api/v1/shortlist/p1",
        headers: { cookie },
      });
      expect(delMissing.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
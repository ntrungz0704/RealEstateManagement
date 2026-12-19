import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../../app.js";
import { applyCustomerMigrations } from "../../core/db/migrate.js";

describe("WP-04 Customer CRM Backend", () => {
  let built: BuiltApp;
  let authCookie: string;

  beforeEach(async () => {
    built = await buildApp({
      env: {
        HOST: "127.0.0.1",
        PORT: 0,
        NODE_ENV: "test",
        DATA_DIR: "./data-test",
        DATABASE_PATH: ":memory:",
        SQLITE_BUSY_TIMEOUT_MS: 5000,
        SESSION_TIMEOUT_HOURS: 24,
        LOGIN_MAX_ATTEMPTS: 5,
        LOGIN_LOCKOUT_MINUTES: 15,
        MAX_IMAGE_UPLOAD_MB: 10,
        MAX_PDF_UPLOAD_MB: 20,
      },
    });

    // Register & login single user
    await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "Password123!" },
    });
    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "admin", password: "Password123!" },
    });
    const setCookie = loginRes.headers["set-cookie"];
    authCookie = Array.isArray(setCookie) ? setCookie[0]! : String(setCookie);
  });

  afterEach(async () => {
    await built.app.close();
  });

  it("enforces authentication (401) and idempotent migration", async () => {
    const unauth = await built.app.inject({
      method: "GET",
      url: "/api/v1/customers",
    });
    expect(unauth.statusCode).toBe(401);

    // Idempotent second migration call
    await expect(
      applyCustomerMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
  });

  it("creates, normalizes VN phone & email, rejects duplicates (409), and allows reuse after soft-delete", async () => {
    const c1 = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: {
        fullName: "Nguyễn Văn A",
        phone: "+84 912-345-678",
        email: "  VanA@Example.COM ",
        sourceTag: "ZALO",
      },
    });
    expect(c1.statusCode).toBe(201);
    const body1 = c1.json();
    expect(body1.phone).toBe("0912345678");
    expect(body1.email).toBe("vana@example.com");
    expect(body1.pipelineStage).toBe("NEW_LEAD");
    expect(body1.sourceTag).toBe("ZALO");

    // Duplicate phone with domestic format -> 409
    const dupPhone = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Other", phone: "0912345678" },
    });
    expect(dupPhone.statusCode).toBe(409);
    expect(dupPhone.json()).toMatchObject({
      error: { code: "DUPLICATE_CUSTOMER" },
    });

    // Duplicate email -> 409
    const dupEmail = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Other", email: "vana@example.com" },
    });
    expect(dupEmail.statusCode).toBe(409);

    // Invalid VN phone -> 400
    const badPhone = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Bad", phone: "12345" },
    });
    expect(badPhone.statusCode).toBe(400);

    // Soft-delete c1 -> reuse phone & email succeeds
    const del = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/customers/${body1.id}`,
      headers: { cookie: authCookie },
    });
    expect(del.statusCode).toBe(200);

    const reuse = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: {
        fullName: "Nguyễn Văn A Mới",
        phone: "84912345678",
        email: "vana@example.com",
      },
    });
    expect(reuse.statusCode).toBe(201);
  });

  it("supports all 7 pipeline stages, backward/reopen transitions, search, filter, and pagination", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Trần Thị B", sourceTag: "FACEBOOK" },
    });
    const id = createRes.json().id;

    for (const stage of [
      "CONTACTED",
      "QUALIFIED",
      "VIEWING_SCHEDULED",
      "NEGOTIATING",
      "WON",
      "LOST",
      "CONTACTED",
    ]) {
      const patch = await built.app.inject({
        method: "PATCH",
        url: `/api/v1/customers/${id}`,
        headers: { cookie: authCookie },
        payload: { pipelineStage: stage },
      });
      expect(patch.statusCode).toBe(200);
      expect(patch.json().pipelineStage).toBe(stage);
    }

    const listRes = await built.app.inject({
      method: "GET",
      url: "/api/v1/customers?q=Trần&pipelineStage=CONTACTED&sourceTag=FACEBOOK&page=1&pageSize=10",
      headers: { cookie: authCookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().total).toBe(1);
    expect(listRes.json().items[0].id).toBe(id);
  });

  it("manages customer-property links (POST/PATCH/DELETE) and preserves deleted-property indicator", async () => {
    const custRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Lê Văn C" },
    });
    const customerId = custRes.json().id;

    // Seed a property directly
    const propId = "prop-1";
    const now = new Date().toISOString();
    await built.dbConn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, verification_status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        propId,
        "BDS-0001",
        "Nhà phố Quận 1",
        "SALE",
        "TOWNHOUSE",
        "AVAILABLE",
        "UNVERIFIED",
        now,
        now,
      ],
    });

    const linkRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
      payload: { status: "INTERESTED", notes: "Quan tâm" },
    });
    expect(linkRes.statusCode).toBe(201);

    // Duplicate link -> 409
    const dupLink = await built.app.inject({
      method: "POST",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
      payload: { status: "VIEWED" },
    });
    expect(dupLink.statusCode).toBe(409);

    // Empty PATCH -> 400
    const emptyPatch = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
      payload: {},
    });
    expect(emptyPatch.statusCode).toBe(400);

    // Valid PATCH
    const patchLink = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
      payload: { status: "VIEWED", notes: "Đã xem thực tế" },
    });
    expect(patchLink.statusCode).toBe(200);
    expect(patchLink.json().status).toBe("VIEWED");

    // Soft-delete property -> detail shows propertyDeleted: true
    await built.dbConn.client.execute({
      sql: "UPDATE properties SET deleted_at = ? WHERE id = ?",
      args: [now, propId],
    });
    const detail = await built.app.inject({
      method: "GET",
      url: `/api/v1/customers/${customerId}`,
      headers: { cookie: authCookie },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().linkedProperties[0].propertyDeleted).toBe(true);

    // Unlink -> 200
    const unlink = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
    });
    expect(unlink.statusCode).toBe(200);

    // Linking to soft-deleted property -> 404
    const linkDeletedProp = await built.app.inject({
      method: "POST",
      url: `/api/v1/customers/${customerId}/properties/${propId}`,
      headers: { cookie: authCookie },
      payload: { status: "INTERESTED" },
    });
    expect(linkDeletedProp.statusCode).toBe(404);
  });

  it("validates budget/area ranges, invalid pipelineStage, and deterministic sorting", async () => {
    const badBudget = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: {
        fullName: "Range Test",
        budgetMinVnd: 5000,
        budgetMaxVnd: 1000,
      },
    });
    expect(badBudget.statusCode).toBe(400);

    const badStage = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Stage Test", pipelineStage: "INVALID_STAGE" },
    });
    expect(badStage.statusCode).toBe(400);

    await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Zebra" },
    });
    await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Alpha" },
    });

    const sorted = await built.app.inject({
      method: "GET",
      url: "/api/v1/customers?sortBy=fullName&sortDir=asc",
      headers: { cookie: authCookie },
    });
    expect(sorted.statusCode).toBe(200);
    expect(
      sorted.json().items.map((i: { fullName: string }) => i.fullName),
    ).toEqual(["Alpha", "Zebra"]);
  });

  it("enforces Phone Policy B (Vietnamese mobile + geographic landline normalization, duplicates, and rejections)", async () => {
    const hn = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Công ty HN", phone: "+84 24 3825 1234" },
    });
    expect(hn.statusCode).toBe(201);
    expect(hn.json().phone).toBe("02438251234");

    const dupHn = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Dup HN", phone: "842438251234" },
    });
    expect(dupHn.statusCode).toBe(409);

    const dn = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Công ty ĐN", phone: "0236.382.1234" },
    });
    expect(dn.statusCode).toBe(201);
    expect(dn.json().phone).toBe("02363821234");

    for (const bad of [
      "02981234567",
      "0241234567",
      "0123456789",
      "+14155552671",
      "09123abcde",
    ]) {
      const res = await built.app.inject({
        method: "POST",
        url: "/api/v1/customers",
        headers: { cookie: authCookie },
        payload: { fullName: "Invalid", phone: bad },
      });
      expect(res.statusCode).toBe(400);
    }

    await built.app.inject({
      method: "DELETE",
      url: `/api/v1/customers/${hn.json().id}`,
      headers: { cookie: authCookie },
    });
    const reuseHn = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Công ty HN Mới", phone: "02438251234" },
    });
    expect(reuseHn.statusCode).toBe(201);
  });
});

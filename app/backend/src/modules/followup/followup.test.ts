import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../../app.js";
import { applyFollowUpMigrations } from "../../core/db/migrate.js";

describe("WP-05 Customer Follow-up Backend", () => {
  let built: BuiltApp;
  let authCookie: string;
  let customerId: string;
  const propertyId = "prop-wp05-1";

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

    const custRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie: authCookie },
      payload: { fullName: "Khách WP-05" },
    });
    customerId = custRes.json().id;

    const now = new Date().toISOString();
    await built.dbConn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, verification_status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        propertyId,
        "BDS-0501",
        "Căn hộ WP-05",
        "SALE",
        "APARTMENT",
        "AVAILABLE",
        "UNVERIFIED",
        now,
        now,
      ],
    });
  });

  afterEach(async () => {
    await built.app.close();
  });

  it("AC-WP05-01 & AC-WP05-02: enforces 401 auth and idempotent migration", async () => {
    expect(
      (
        await built.app.inject({
          method: "GET",
          url: `/api/v1/customers/${customerId}/interactions`,
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (await built.app.inject({ method: "GET", url: "/api/v1/appointments" }))
        .statusCode,
    ).toBe(401);
    expect(
      (await built.app.inject({ method: "GET", url: "/api/v1/tasks" }))
        .statusCode,
    ).toBe(401);

    await expect(
      applyFollowUpMigrations(built.dbConn.client),
    ).resolves.toBeUndefined();
  });

  it("AC-WP05-03 (OD-05-01): creates, updates, hard-deletes interactions, and preserves history on parent soft-delete", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/customers/${customerId}/interactions`,
      headers: { cookie: authCookie },
      payload: {
        type: "PHONE_CALL",
        content: "Gọi tư vấn căn hộ",
        propertyId,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const interactionId = createRes.json().id;

    const patchRes = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/customers/${customerId}/interactions/${interactionId}`,
      headers: { cookie: authCookie },
      payload: {
        type: "ZALO" in {} ? "MESSAGE" : "MESSAGE",
        content: "Đã nhắn Zalo",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().content).toBe("Đã nhắn Zalo");

    // Soft-delete property -> interaction still visible with propertyDeleted: true
    await built.dbConn.client.execute({
      sql: "UPDATE properties SET deleted_at = ? WHERE id = ?",
      args: [new Date().toISOString(), propertyId],
    });
    const listRes = await built.app.inject({
      method: "GET",
      url: `/api/v1/customers/${customerId}/interactions`,
      headers: { cookie: authCookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items[0].propertyDeleted).toBe(true);

    // Hard-delete interaction -> physically removed
    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/v1/customers/${customerId}/interactions/${interactionId}`,
      headers: { cookie: authCookie },
    });
    expect(delRes.statusCode).toBe(200);
    const dbCheck = await built.dbConn.client.execute({
      sql: "SELECT id FROM customer_interactions WHERE id = ?",
      args: [interactionId],
    });
    expect(dbCheck.rows.length).toBe(0);
  });

  it("AC-WP05-04 & AC-WP05-06 (OD-05-02 & OD-05-04): supports all 4 appointment statuses, rescheduling, and no auto-interaction", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/appointments",
      headers: { cookie: authCookie },
      payload: {
        customerId,
        propertyId,
        scheduledAt: "2026-12-20T09:00:00.000Z",
        notes: "Hẹn xem sáng",
      },
    });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.json().status).toBe("SCHEDULED");
    const apptId = createRes.json().id;

    // Reschedule updates existing record
    const resched = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/appointments/${apptId}`,
      headers: { cookie: authCookie },
      payload: { scheduledAt: "2026-12-21T10:00:00.000Z" },
    });
    expect(resched.statusCode).toBe(200);
    expect(resched.json().scheduledAt).toBe("2026-12-21T10:00:00.000Z");

    // All 4 statuses + invalid status 400
    for (const status of ["NO_SHOW", "SCHEDULED", "CANCELLED", "COMPLETED"]) {
      const r = await built.app.inject({
        method: "PATCH",
        url: `/api/v1/appointments/${apptId}`,
        headers: { cookie: authCookie },
        payload: { status },
      });
      expect(r.statusCode).toBe(200);
      expect(r.json().status).toBe(status);
    }

    const badStatus = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/appointments/${apptId}`,
      headers: { cookie: authCookie },
      payload: { status: "INVALID_STATUS" },
    });
    expect(badStatus.statusCode).toBe(400);

    // OD-05-04: Completing appointment does NOT auto-create interaction
    const interactions = await built.app.inject({
      method: "GET",
      url: `/api/v1/customers/${customerId}/interactions`,
      headers: { cookie: authCookie },
    });
    expect(interactions.json().total).toBe(0);
  });

  it("AC-WP05-05, AC-WP05-06 & AC-WP05-07 (OD-05-03 & OD-05-04): requires customerId on tasks, sets/clears completedAt, and no auto-interaction", async () => {
    // Missing customerId -> 400
    const missingCust = await built.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      headers: { cookie: authCookie },
      payload: { title: "Task không khách" },
    });
    expect(missingCust.statusCode).toBe(400);

    // Valid task with null propertyId
    const createRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      headers: { cookie: authCookie },
      payload: {
        title: "Gọi lại khách",
        customerId,
        priority: "HIGH",
        dueAt: "2026-12-18T10:00:00.000Z",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const taskId = createRes.json().id;
    expect(createRes.json().completedAt).toBeNull();

    // Mark DONE -> completedAt set, no auto-interaction
    const doneRes = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/tasks/${taskId}`,
      headers: { cookie: authCookie },
      payload: { status: "DONE" },
    });
    expect(doneRes.statusCode).toBe(200);
    expect(doneRes.json().completedAt).not.toBeNull();

    // Reopen OPEN -> completedAt cleared
    const reopenRes = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/tasks/${taskId}`,
      headers: { cookie: authCookie },
      payload: { status: "OPEN" },
    });
    expect(reopenRes.statusCode).toBe(200);
    expect(reopenRes.json().completedAt).toBeNull();

    const interactions = await built.app.inject({
      method: "GET",
      url: `/api/v1/customers/${customerId}/interactions`,
      headers: { cookie: authCookie },
    });
    expect(interactions.json().total).toBe(0);
  });
});

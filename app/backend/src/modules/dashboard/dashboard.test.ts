import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../../app.js";
import { DashboardService, getLocalDayBoundsUtc } from "./dashboard.service.js";

describe("WP-06 Dashboard Backend", () => {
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

  it("AC-WP06-01: enforces 401 on unauthenticated GET /api/v1/dashboard/summary and returns empty state", async () => {
    const unauth = await built.app.inject({
      method: "GET",
      url: "/api/v1/dashboard/summary",
    });
    expect(unauth.statusCode).toBe(401);

    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/dashboard/summary",
      headers: { cookie: authCookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      kpis: {
        activeProperties: 0,
        activeCustomers: 0,
        todayAppointments: 0,
        overdueTasks: 0,
      },
      propertyByAvailability: [],
      upcomingAppointments: [],
      attentionTasks: [],
      recentInteractions: [],
      sectionErrors: {},
    });
  });

  it("AC-WP06-02..04 & TP-06-01..03: computes KPIs, local-day boundaries, soft-delete exclusion, and 5-item caps", async () => {
    const now = new Date("2026-12-19T05:00:00.000Z"); // 12:00 UTC+7
    const { startUtcIso, endUtcIso } = getLocalDayBoundsUtc(now, 420);

    // Seed 2 active properties + 1 soft-deleted property
    for (const [id, code, status, deletedAt] of [
      ["p1", "BDS-01", "AVAILABLE", null],
      ["p2", "BDS-02", "NEGOTIATING", null],
      ["p3", "BDS-03", "AVAILABLE", "2026-12-19T01:00:00.000Z"],
    ] as const) {
      await built.dbConn.client.execute({
        sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, verification_status, created_at, updated_at, deleted_at)
              VALUES (?, ?, ?, 'SALE', 'APARTMENT', ?, 'UNVERIFIED', ?, ?, ?)`,
        args: [id, code, code, status, startUtcIso, startUtcIso, deletedAt],
      });
    }

    // Seed 1 active customer + 1 soft-deleted customer
    await built.dbConn.client.execute({
      sql: `INSERT INTO customers (id, full_name, source_tag, pipeline_stage, created_at, updated_at, deleted_at)
            VALUES ('c1', 'Khách 1', 'MANUAL', 'NEW_LEAD', ?, ?, NULL),
                   ('c2', 'Khách 2', 'MANUAL', 'NEW_LEAD', ?, ?, '2026-12-19T01:00:00.000Z')`,
      args: [startUtcIso, startUtcIso, startUtcIso, startUtcIso],
    });

    // Seed appointments: 1 today SCHEDULED, 1 next-day boundary SCHEDULED, 1 today CANCELLED
    await built.dbConn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES ('a1', 'c1', 'p1', ?, 'SCHEDULED', ?, ?),
                   ('a2', 'c1', 'p1', ?, 'SCHEDULED', ?, ?),
                   ('a3', 'c1', 'p1', ?, 'CANCELLED', ?, ?)`,
      args: [
        "2026-12-19T06:00:00.000Z",
        startUtcIso,
        startUtcIso,
        endUtcIso,
        startUtcIso,
        startUtcIso,
        "2026-12-19T07:00:00.000Z",
        startUtcIso,
        startUtcIso,
      ],
    });

    // Seed 6 tasks (overdue, due later, null dueAt, DONE) -> capped at 5, overdue first
    await built.dbConn.client.execute({
      sql: `INSERT INTO crm_tasks (id, customer_id, title, due_at, status, priority, created_at, updated_at)
            VALUES ('t-done', 'c1', 'Done', '2026-12-18T00:00:00.000Z', 'DONE', 'HIGH', ?, ?),
                   ('t-null', 'c1', 'No Due', NULL, 'OPEN', 'LOW', ?, ?),
                   ('t-over', 'c1', 'Overdue', '2026-12-18T10:00:00.000Z', 'OPEN', 'HIGH', ?, ?),
                   ('t-f1', 'c1', 'Future 1', '2026-12-20T01:00:00.000Z', 'OPEN', 'MEDIUM', ?, ?),
                   ('t-f2', 'c1', 'Future 2', '2026-12-20T02:00:00.000Z', 'OPEN', 'MEDIUM', ?, ?),
                   ('t-f3', 'c1', 'Future 3', '2026-12-20T03:00:00.000Z', 'OPEN', 'MEDIUM', ?, ?)`,
      args: Array(12).fill(startUtcIso),
    });

    // Seed 6 interactions -> capped at 5, newest created_at DESC
    for (let i = 1; i <= 6; i++) {
      await built.dbConn.client.execute({
        sql: `INSERT INTO customer_interactions (id, customer_id, type, content, occurred_at, created_at, updated_at)
              VALUES (?, 'c1', 'NOTE', ?, ?, ?, ?)`,
        args: [
          `i${i}`,
          `Note ${i}`,
          `2026-12-19T0${i}:00:00.000Z`,
          `2026-12-19T0${i}:00:00.000Z`,
          `2026-12-19T0${i}:00:00.000Z`,
        ],
      });
    }

    const summary = await new DashboardService(built.dbConn.client).getSummary(
      now,
      420,
    );
    expect(summary.kpis).toEqual({
      activeProperties: 2,
      activeCustomers: 1,
      todayAppointments: 1,
      overdueTasks: 1,
    });
    expect(summary.propertyByAvailability).toEqual([
      { status: "AVAILABLE", count: 1 },
      { status: "NEGOTIATING", count: 1 },
    ]);
    expect(summary.upcomingAppointments.length).toBe(2);
    expect(summary.attentionTasks.length).toBe(5);
    expect(summary.attentionTasks[0]?.id).toBe("t-over");
    expect(summary.attentionTasks[0]?.isOverdue).toBe(true);
    expect(summary.recentInteractions.length).toBe(5);
    expect(summary.recentInteractions[0]?.id).toBe("i6");
  });
});

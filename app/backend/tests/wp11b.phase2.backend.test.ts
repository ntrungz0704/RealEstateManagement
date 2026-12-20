import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyAuthMigrations,
  applyCustomerMigrations,
  applyDealAndViewingMigrations,
  applyFollowUpMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../src/core/db/migrate.js";
import { deals, properties } from "../src/core/db/schema.js";
import {
  createSqliteConnection,
  type SqliteConnection,
} from "../src/core/db/sqlite.js";
import { applyDuplicateMigrations } from "../src/modules/duplicate/duplicate.migrations.js";
import { DealError, DealService } from "../src/modules/deal/deal.service.js";
import {
  ViewingError,
  ViewingService,
} from "../src/modules/viewing/viewing.service.js";

describe("WP-11B Phase 2 — Deal & Property Viewing Backend Services", () => {
  let conn: SqliteConnection;
  let dealService: DealService;
  let viewingService: ViewingService;
  const now = "2026-12-20T05:00:00.000Z";
  const prop1 = "p2-prop-1";
  const prop2 = "p2-prop-2";
  const propDeleted = "p2-prop-del";
  const cust1 = "p2-cust-1";
  const cust2 = "p2-cust-2";
  const custDeleted = "p2-cust-del";

  beforeEach(async () => {
    conn = await createSqliteConnection(":memory:");
    await applyAuthMigrations(conn.client);
    await applySourceMigrations(conn.client);
    await applyPropertyMigrations(conn.client);
    await applyDuplicateMigrations(conn.client);
    await applyCustomerMigrations(conn.client);
    await applyFollowUpMigrations(conn.client);
    await applyDealAndViewingMigrations(conn.client);

    dealService = new DealService(conn.db);
    viewingService = new ViewingService(conn.db);

    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, price_vnd, availability_status, created_at, updated_at)
            VALUES (?, 'BDS-0001', 'Nhà phố Q7', 'SALE', 'TOWNHOUSE', 5000000000, 'FOR_SALE', ?, ?)`,
      args: [prop1, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, price_vnd, availability_status, created_at, updated_at)
            VALUES (?, 'BDS-0002', 'Căn hộ Q1', 'SALE', 'APARTMENT', 3000000000, 'FOR_SALE', ?, ?)`,
      args: [prop2, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, created_at, updated_at, deleted_at)
            VALUES (?, 'BDS-0003', 'Đã xóa', 'SALE', 'TOWNHOUSE', ?, ?, ?)`,
      args: [propDeleted, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO customers (id, full_name, created_at, updated_at) VALUES (?, 'Khách 1', ?, ?)`,
      args: [cust1, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO customers (id, full_name, created_at, updated_at) VALUES (?, 'Khách 2', ?, ?)`,
      args: [cust2, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO customers (id, full_name, created_at, updated_at, deleted_at) VALUES (?, 'Khách xóa', ?, ?, ?)`,
      args: [custDeleted, now, now, now],
    });
  });

  afterEach(() => {
    conn?.close();
  });

  it("creates Deals at NEGOTIATING with unique DEAL-* codes, enforces immutable fields, allows multiple active Deals with non-blocking warnings, and rejects soft-deleted refs", async () => {
    await expect(
      dealService.createDeal({
        propertyId: propDeleted,
        primaryCustomerId: cust1,
        transactionType: "SALE",
      }),
    ).rejects.toMatchObject({ code: "PROPERTY_NOT_FOUND", statusCode: 404 });

    await expect(
      dealService.createDeal({
        propertyId: prop1,
        primaryCustomerId: custDeleted,
        transactionType: "SALE",
      }),
    ).rejects.toMatchObject({ code: "CUSTOMER_NOT_FOUND", statusCode: 404 });

    const r1 = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });
    expect(r1.deal.status).toBe("NEGOTIATING");
    expect(r1.deal.code).toBe("DEAL-0001");
    expect(r1.warnings).toEqual([]);

    // Multiple active Deals for same pair, same property, same customer -> allowed with non-blocking warnings
    const r2 = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });
    expect(r2.deal.code).toBe("DEAL-0002");
    expect(r2.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining([
        "PAIR_HAS_ACTIVE_DEALS",
        "PROPERTY_HAS_ACTIVE_DEALS",
        "CUSTOMER_HAS_ACTIVE_DEALS",
      ]),
    );

    // Immutable propertyId / primaryCustomerId / status via updateDeal rejected
    await expect(
      dealService.updateDeal(r1.deal.id, { propertyId: prop2 }),
    ).rejects.toMatchObject({ code: "IMMUTABLE_FIELD", statusCode: 400 });
    await expect(
      dealService.updateDeal(r1.deal.id, { primaryCustomerId: cust2 }),
    ).rejects.toMatchObject({ code: "IMMUTABLE_FIELD", statusCode: 400 });
    await expect(
      dealService.updateDeal(r1.deal.id, { status: "DEPOSIT" }),
    ).rejects.toMatchObject({
      code: "STATUS_TRANSITION_REQUIRED",
      statusCode: 400,
    });
  });

  it("enforces full Deal transition matrix, LOST/CANCELLED failureReason, Reopen reason, terminal COMPLETED, append-only history, and never mutates Property availability", async () => {
    const { deal } = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });

    // NEGOTIATING -> LOST without failureReason rejected
    await expect(
      dealService.transitionDealStatus(deal.id, { status: "LOST" }),
    ).rejects.toMatchObject({
      code: "FAILURE_REASON_REQUIRED",
      statusCode: 400,
    });

    // NEGOTIATING -> LOST with failureReason
    const lost = await dealService.transitionDealStatus(deal.id, {
      status: "LOST",
      failureReason: "PRICE_MISMATCH",
      failureNote: "Chênh 300 triệu",
    });
    expect(lost.status).toBe("LOST");
    expect(lost.failureReason).toBe("PRICE_MISMATCH");

    // Reopen LOST -> NEGOTIATING without changeReason rejected
    await expect(
      dealService.transitionDealStatus(deal.id, { status: "NEGOTIATING" }),
    ).rejects.toMatchObject({
      code: "REOPEN_REASON_REQUIRED",
      statusCode: 400,
    });

    // Reopen LOST -> NEGOTIATING with reason
    const reopened = await dealService.transitionDealStatus(deal.id, {
      status: "NEGOTIATING",
      changeReason: "Chủ nhà giảm giá",
    });
    expect(reopened.status).toBe("NEGOTIATING");

    // NEGOTIATING -> DEPOSIT -> NEGOTIATING -> CONTRACTED -> COMPLETED
    await dealService.transitionDealStatus(deal.id, {
      status: "DEPOSIT",
      depositAmountVnd: 100000000,
      depositDate: "2026-12-20",
    });
    await dealService.transitionDealStatus(deal.id, {
      status: "NEGOTIATING",
      changeReason: "Thương lượng lại điều khoản",
    });
    await dealService.transitionDealStatus(deal.id, { status: "CONTRACTED" });
    const completed = await dealService.transitionDealStatus(deal.id, {
      status: "COMPLETED",
    });
    expect(completed.status).toBe("COMPLETED");

    // COMPLETED is terminal
    await expect(
      dealService.transitionDealStatus(deal.id, {
        status: "NEGOTIATING",
        changeReason: "Try reopen",
      }),
    ).rejects.toMatchObject({
      code: "DEAL_COMPLETED_TERMINAL",
      statusCode: 409,
    });

    // Append-only history preserved all 7 status events (Created + 6 transitions)
    const history = await dealService.getDealHistory(deal.id);
    expect(history.length).toBe(7);

    // Property availabilityStatus NEVER auto-changed (remains FOR_SALE)
    const [propAfter] = await conn.db
      .select()
      .from(properties)
      .where(eq(properties.id, prop1));
    expect(propAfter?.availabilityStatus).toBe("FOR_SALE");
  });

  it("rolls back Deal transition atomically when deal_history insertion fails, and handles concurrent transitions safely", async () => {
    const { deal } = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });

    const failingHistoryService = new DealService(conn.db, async () => {
      throw new Error("Simulated deal_history write failure");
    });

    await expect(
      failingHistoryService.transitionDealStatus(deal.id, {
        status: "DEPOSIT",
      }),
    ).rejects.toThrow("Simulated deal_history write failure");

    // Deal must still be NEGOTIATING (rolled back)
    const [afterRollback] = await conn.db
      .select()
      .from(deals)
      .where(eq(deals.id, deal.id));
    expect(afterRollback?.status).toBe("NEGOTIATING");

    // Concurrent conflicting transitions: DEPOSIT vs LOST -> one succeeds, one fails with 409, history matches final status
    const results = await Promise.allSettled([
      dealService.transitionDealStatus(deal.id, { status: "DEPOSIT" }),
      dealService.transitionDealStatus(deal.id, {
        status: "LOST",
        failureReason: "CUSTOMER_WITHDREW",
      }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      DealError,
    );

    // Verify final Deal status matches the single winning transition and deal_history has zero duplicates/inconsistencies
    const winnerStatus = (
      fulfilled[0] as PromiseFulfilledResult<{ status: string }>
    ).value.status;
    const [finalDeal] = await conn.db
      .select()
      .from(deals)
      .where(eq(deals.id, deal.id));
    expect(finalDeal?.status).toBe(winnerStatus);
    const finalHistory = await dealService.getDealHistory(deal.id);
    expect(finalHistory.length).toBe(2); // DealCreated + 1 winning transition
    expect(finalHistory[0]?.newValue).toBe(winnerStatus);
  });

  it("enforces soft-delete semantics for Deals and Viewings without losing deal_history or breaking referential integrity", async () => {
    const { deal } = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });
    const viewing = await viewingService.createViewing({
      propertyId: prop1,
      customerId: cust1,
      dealId: deal.id,
      viewedAt: now,
      outcome: "INTERESTED",
    });

    // Soft-delete Viewing -> hidden from getViewingById (404), Deal unaffected
    await viewingService.softDeleteViewing(viewing.id);
    await expect(
      viewingService.getViewingById(viewing.id),
    ).rejects.toMatchObject({ code: "VIEWING_NOT_FOUND", statusCode: 404 });

    // Soft-delete Deal -> hidden from getDealById (404), deal_history preserved in DB
    await dealService.softDeleteDeal(deal.id);
    await expect(dealService.getDealById(deal.id)).rejects.toMatchObject({
      code: "DEAL_NOT_FOUND",
      statusCode: 404,
    });
    const rawHistory = await conn.client.execute({
      sql: "SELECT COUNT(*) AS cnt FROM deal_history WHERE deal_id = ?",
      args: [deal.id],
    });
    expect(Number(rawHistory.rows[0]?.cnt)).toBe(1);
  });

  it("enforces Viewing independence, Appointment cross-record validation (rejects mismatch/CANCELLED/NO_SHOW), and Deal linkage including closed Deals", async () => {
    // Seed Appointments: COMPLETED (valid), CANCELLED, NO_SHOW, and mismatched property
    await conn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES ('appt-ok', ?, ?, ?, 'COMPLETED', ?, ?)`,
      args: [cust1, prop1, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES ('appt-cancel', ?, ?, ?, 'CANCELLED', ?, ?)`,
      args: [cust1, prop1, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES ('appt-noshow', ?, ?, ?, 'NO_SHOW', ?, ?)`,
      args: [cust1, prop1, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES ('appt-other-prop', ?, ?, ?, 'COMPLETED', ?, ?)`,
      args: [cust1, prop2, now, now, now],
    });

    // Standalone Viewing (no Appointment, no Deal)
    const standalone = await viewingService.createViewing({
      propertyId: prop1,
      customerId: cust1,
      viewedAt: now,
      outcome: "INTERESTED",
      interestLevel: 4,
    });
    expect(standalone.appointmentId).toBeNull();
    expect(standalone.dealId).toBeNull();

    // Reject CANCELLED, NO_SHOW, and mismatched Property Appointment
    await expect(
      viewingService.createViewing({
        propertyId: prop1,
        customerId: cust1,
        appointmentId: "appt-cancel",
        viewedAt: now,
        outcome: "CONSIDERING",
      }),
    ).rejects.toMatchObject({
      code: "APPOINTMENT_INVALID_STATUS",
      statusCode: 400,
    });

    await expect(
      viewingService.createViewing({
        propertyId: prop1,
        customerId: cust1,
        appointmentId: "appt-noshow",
        viewedAt: now,
        outcome: "CONSIDERING",
      }),
    ).rejects.toMatchObject({
      code: "APPOINTMENT_INVALID_STATUS",
      statusCode: 400,
    });

    await expect(
      viewingService.createViewing({
        propertyId: prop1,
        customerId: cust1,
        appointmentId: "appt-other-prop",
        viewedAt: now,
        outcome: "CONSIDERING",
      }),
    ).rejects.toMatchObject({
      code: "APPOINTMENT_PROPERTY_MISMATCH",
      statusCode: 400,
    });

    // Valid COMPLETED Appointment + COMPLETED Deal linkage allowed
    const { deal } = await dealService.createDeal({
      propertyId: prop1,
      primaryCustomerId: cust1,
      transactionType: "SALE",
    });
    await dealService.transitionDealStatus(deal.id, { status: "DEPOSIT" });
    await dealService.transitionDealStatus(deal.id, { status: "COMPLETED" });

    const linkedClosed = await viewingService.createViewing({
      propertyId: prop1,
      customerId: cust1,
      appointmentId: "appt-ok",
      dealId: deal.id,
      viewedAt: now,
      outcome: "OFFERED",
      offeredPriceVnd: 4800000000,
    });
    expect(linkedClosed.dealId).toBe(deal.id);
    expect(linkedClosed.appointmentId).toBe("appt-ok");

    // Reject Deal property mismatch
    await expect(
      viewingService.createViewing({
        propertyId: prop2,
        customerId: cust1,
        dealId: deal.id,
        viewedAt: now,
        outcome: "CONSIDERING",
      }),
    ).rejects.toBeInstanceOf(ViewingError);
  });
});

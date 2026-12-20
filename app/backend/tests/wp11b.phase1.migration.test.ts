import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyAuthMigrations,
  applyCustomerMigrations,
  applyDealAndViewingMigrations,
  applyFollowUpMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "../src/core/db/migrate.js";
import {
  createSqliteConnection,
  type SqliteConnection,
} from "../src/core/db/sqlite.js";
import { applyDuplicateMigrations } from "../src/modules/duplicate/duplicate.migrations.js";

async function runExistingMigrations(conn: SqliteConnection): Promise<void> {
  await applyAuthMigrations(conn.client);
  await applySourceMigrations(conn.client);
  await applyPropertyMigrations(conn.client);
  await applyDuplicateMigrations(conn.client);
  await applyCustomerMigrations(conn.client);
  await applyFollowUpMigrations(conn.client);
}

describe("WP-11B Phase 1 — Database Schema, Constraints & Migrations", () => {
  let conn: SqliteConnection;
  const now = "2026-12-20T00:00:00.000Z";
  const propId1 = "prop-11b-01";
  const propId2 = "prop-11b-02";
  const custId1 = "cust-11b-01";
  const custId2 = "cust-11b-02";
  const apptId1 = "appt-11b-01";

  beforeEach(async () => {
    conn = await createSqliteConnection(":memory:");
    await runExistingMigrations(conn);

    // Seed representative existing Property, Customer, and ViewingAppointment records
    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, created_at, updated_at)
            VALUES (?, 'BDS-0001', 'Nhà phố Q7', 'SALE', 'TOWNHOUSE', ?, ?)`,
      args: [propId1, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, created_at, updated_at)
            VALUES (?, 'BDS-0002', 'Căn hộ Q1', 'SALE', 'APARTMENT', ?, ?)`,
      args: [propId2, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO customers (id, full_name, created_at, updated_at)
            VALUES (?, 'Nguyễn Văn A', ?, ?)`,
      args: [custId1, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO customers (id, full_name, created_at, updated_at)
            VALUES (?, 'Trần Thị B', ?, ?)`,
      args: [custId2, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'SCHEDULED', ?, ?)`,
      args: [apptId1, custId1, propId1, now, now, now],
    });
  });

  afterEach(() => {
    conn?.close();
  });

  it("applies migration idempotently on existing DB, preserves BDS & DEAL sequences, existing records, and FK enforcement", async () => {
    // Verify FK enforcement is ON
    const fkRes = await conn.client.execute("PRAGMA foreign_keys");
    expect(Number(fkRes.rows[0]?.foreign_keys)).toBe(1);

    // Bump BDS sequence to verify it stays unchanged
    await conn.client.execute(
      "UPDATE property_sequences SET next_val = 42 WHERE name = 'BDS'",
    );

    // First run
    await applyDealAndViewingMigrations(conn.client);

    const dealSeq1 = await conn.client.execute(
      "SELECT next_val FROM property_sequences WHERE name = 'DEAL'",
    );
    expect(Number(dealSeq1.rows[0]?.next_val)).toBe(1);

    // Advance DEAL sequence to 7, then re-run migration -> must NOT reset
    await conn.client.execute(
      "UPDATE property_sequences SET next_val = 7 WHERE name = 'DEAL'",
    );
    await applyDealAndViewingMigrations(conn.client);

    const dealSeq2 = await conn.client.execute(
      "SELECT next_val FROM property_sequences WHERE name = 'DEAL'",
    );
    const bdsSeq = await conn.client.execute(
      "SELECT next_val FROM property_sequences WHERE name = 'BDS'",
    );
    expect(Number(dealSeq2.rows[0]?.next_val)).toBe(7);
    expect(Number(bdsSeq.rows[0]?.next_val)).toBe(42);

    // Existing records intact
    const propCount = await conn.client.execute(
      "SELECT COUNT(*) AS cnt FROM properties",
    );
    const custCount = await conn.client.execute(
      "SELECT COUNT(*) AS cnt FROM customers",
    );
    expect(Number(propCount.rows[0]?.cnt)).toBe(2);
    expect(Number(custCount.rows[0]?.cnt)).toBe(2);
  });

  it("enforces Deal status CHECK, rejects LEAD/QUALIFIED/invalid, enforces non-negative money, UNIQUE code, FKs, and allows multiple active Deals", async () => {
    await applyDealAndViewingMigrations(conn.client);

    const validStatuses = [
      "NEGOTIATING",
      "DEPOSIT",
      "CONTRACTED",
      "COMPLETED",
      "LOST",
      "CANCELLED",
    ];
    for (let i = 0; i < validStatuses.length; i++) {
      await conn.client.execute({
        sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, asking_price_vnd, agreed_price_vnd, deposit_amount_vnd, opened_at, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, NULL, 0, NULL, ?, ?, ?)`,
        args: [
          `deal-s-${i}`,
          `DEAL-000${i + 1}`,
          propId1,
          custId1,
          validStatuses[i]!,
          now,
          now,
          now,
        ],
      });
    }

    // Multiple active Deals for same Property, same Customer, and same Property+Customer pair are allowed
    await conn.client.execute({
      sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, opened_at, created_at, updated_at)
            VALUES ('deal-multi-1', 'DEAL-0101', ?, ?, 'NEGOTIATING', ?, ?, ?)`,
      args: [propId1, custId1, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, opened_at, created_at, updated_at)
            VALUES ('deal-multi-2', 'DEAL-0102', ?, ?, 'DEPOSIT', ?, ?, ?)`,
      args: [propId1, custId2, now, now, now],
    });
    await conn.client.execute({
      sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, opened_at, created_at, updated_at)
            VALUES ('deal-multi-3', 'DEAL-0103', ?, ?, 'CONTRACTED', ?, ?, ?)`,
      args: [propId2, custId1, now, now, now],
    });

    // Reject LEAD, QUALIFIED, invalid status
    for (const badStatus of ["LEAD", "QUALIFIED", "UNKNOWN"]) {
      await expect(
        conn.client.execute({
          sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, opened_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            crypto.randomUUID(),
            `DEAL-BAD-${badStatus}`,
            propId1,
            custId1,
            badStatus,
            now,
            now,
            now,
          ],
        }),
      ).rejects.toThrow();
    }

    // Reject negative monetary values
    for (const col of [
      "asking_price_vnd",
      "agreed_price_vnd",
      "deposit_amount_vnd",
    ]) {
      await expect(
        conn.client.execute({
          sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, ${col}, opened_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, -1, ?, ?, ?)`,
          args: [
            crypto.randomUUID(),
            `DEAL-NEG-${col}`,
            propId1,
            custId1,
            now,
            now,
            now,
          ],
        }),
      ).rejects.toThrow();
    }

    // Reject duplicate Deal code
    await expect(
      conn.client.execute({
        sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, opened_at, created_at, updated_at)
              VALUES ('deal-dup', 'DEAL-0001', ?, ?, ?, ?, ?)`,
        args: [propId1, custId1, now, now, now],
      }),
    ).rejects.toThrow();

    // Reject invalid Property FK and invalid Customer FK
    await expect(
      conn.client.execute({
        sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, opened_at, created_at, updated_at)
              VALUES ('deal-bad-prop', 'DEAL-9001', 'missing-prop', ?, ?, ?, ?)`,
        args: [custId1, now, now, now],
      }),
    ).rejects.toThrow();

    await expect(
      conn.client.execute({
        sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, opened_at, created_at, updated_at)
              VALUES ('deal-bad-cust', 'DEAL-9002', ?, 'missing-cust', ?, ?, ?)`,
        args: [propId1, now, now, now],
      }),
    ).rejects.toThrow();
  });

  it("enforces deal_history FK and supports chronological retrieval", async () => {
    await applyDealAndViewingMigrations(conn.client);

    await conn.client.execute({
      sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, opened_at, created_at, updated_at)
            VALUES ('deal-h-1', 'DEAL-0500', ?, ?, ?, ?, ?)`,
      args: [propId1, custId1, now, now, now],
    });

    await conn.client.execute({
      sql: `INSERT INTO deal_history (id, deal_id, field_name, old_value, new_value, change_reason, changed_at)
            VALUES ('dh-1', 'deal-h-1', 'status', NULL, 'NEGOTIATING', 'Created', ?)`,
      args: [now],
    });

    const hist = await conn.client.execute({
      sql: `SELECT id, field_name, new_value FROM deal_history WHERE deal_id = 'deal-h-1' ORDER BY changed_at DESC, id DESC`,
    });
    expect(hist.rows.length).toBe(1);
    expect(hist.rows[0]?.new_value).toBe("NEGOTIATING");

    // Reject invalid deal_id FK
    await expect(
      conn.client.execute({
        sql: `INSERT INTO deal_history (id, deal_id, field_name, changed_at)
              VALUES ('dh-bad', 'missing-deal', 'status', ?)`,
        args: [now],
      }),
    ).rejects.toThrow();
  });

  it("enforces property_viewings outcomes (rejects NO_SHOW/CANCELLED), interest_level 1..5, non-negative offered_price_vnd, nullable FKs, and allows linking closed Deals", async () => {
    await applyDealAndViewingMigrations(conn.client);

    // Seed a COMPLETED Deal to verify closed Deal linkage is allowed
    await conn.client.execute({
      sql: `INSERT INTO deals (id, code, property_id, primary_customer_id, status, opened_at, created_at, updated_at)
            VALUES ('deal-closed-1', 'DEAL-0600', ?, ?, 'COMPLETED', ?, ?, ?)`,
      args: [propId1, custId1, now, now, now],
    });

    // All 4 approved outcomes accepted (including nullable appointment_id & deal_id, and closed deal_id)
    const validOutcomes = [
      "INTERESTED",
      "CONSIDERING",
      "OFFERED",
      "NOT_SUITABLE",
    ];
    for (let i = 0; i < validOutcomes.length; i++) {
      await conn.client.execute({
        sql: `INSERT INTO property_viewings (id, customer_id, property_id, appointment_id, deal_id, viewed_at, outcome, interest_level, offered_price_vnd, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `view-${i}`,
          custId1,
          propId1,
          i === 0 ? apptId1 : null,
          i === 1 ? "deal-closed-1" : null,
          now,
          validOutcomes[i]!,
          i === 0 ? 1 : i === 1 ? 5 : null,
          i === 2 ? 0 : null,
          now,
          now,
        ],
      });
    }

    // Reject NO_SHOW and CANCELLED outcomes (OD-11B-02)
    for (const badOutcome of ["NO_SHOW", "CANCELLED"]) {
      await expect(
        conn.client.execute({
          sql: `INSERT INTO property_viewings (id, customer_id, property_id, viewed_at, outcome, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            crypto.randomUUID(),
            custId1,
            propId1,
            now,
            badOutcome,
            now,
            now,
          ],
        }),
      ).rejects.toThrow();
    }

    // Reject interest_level out of 1..5
    for (const badLevel of [0, 6]) {
      await expect(
        conn.client.execute({
          sql: `INSERT INTO property_viewings (id, customer_id, property_id, viewed_at, outcome, interest_level, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'INTERESTED', ?, ?, ?)`,
          args: [
            crypto.randomUUID(),
            custId1,
            propId1,
            now,
            badLevel,
            now,
            now,
          ],
        }),
      ).rejects.toThrow();
    }

    // Reject negative offered_price_vnd
    await expect(
      conn.client.execute({
        sql: `INSERT INTO property_viewings (id, customer_id, property_id, viewed_at, outcome, offered_price_vnd, created_at, updated_at)
              VALUES ('view-neg-price', ?, ?, ?, 'OFFERED', -100, ?, ?)`,
        args: [custId1, propId1, now, now, now],
      }),
    ).rejects.toThrow();

    // Reject missing Property or Customer FK
    await expect(
      conn.client.execute({
        sql: `INSERT INTO property_viewings (id, customer_id, property_id, viewed_at, outcome, created_at, updated_at)
              VALUES ('view-bad-prop', ?, 'missing-prop', ?, 'INTERESTED', ?, ?)`,
        args: [custId1, now, now, now],
      }),
    ).rejects.toThrow();

    await expect(
      conn.client.execute({
        sql: `INSERT INTO property_viewings (id, customer_id, property_id, viewed_at, outcome, created_at, updated_at)
              VALUES ('view-bad-cust', 'missing-cust', ?, ?, 'INTERESTED', ?, ?)`,
        args: [propId1, now, now, now],
      }),
    ).rejects.toThrow();
  });
});

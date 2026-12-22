import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { automationEvents } from "../src/core/db/schema.js";
import { EventOutboxService } from "../src/core/events/eventOutbox.service.js";

describe("WP-AUTO-01 — Persistent Event Outbox (Idempotency, Retry & Dead-Letter)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it("enforces idempotency, processes events, retries failures, and moves exhausted events to DEAD_LETTER", async () => {
    const dbPath = path.join(os.tmpdir(), `wp-auto-01-${randomUUID()}.db`);
    const built = await buildApp({
      env: { ...loadEnv(), NODE_ENV: "test", DATABASE_PATH: dbPath },
      logger: false,
    });
    cleanups.push(async () => {
      await built.app.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        try {
          if (fs.existsSync(`${dbPath}${suffix}`)) {
            fs.rmSync(`${dbPath}${suffix}`, { force: true });
          }
        } catch {
          // Windows handle release delay
        }
      }
    });

    const outbox = new EventOutboxService(built.dbConn);
    const handled: string[] = [];
    outbox.registerHandler("DEAL_COMPLETED", async (e) => {
      handled.push(e.aggregateId);
    });
    outbox.registerHandler("PROPERTY_IMPORTED", async () => {
      throw new Error("Simulated transient handler error");
    });

    // 1. Idempotent enqueue
    const first = await outbox.enqueueEvent({
      eventType: "DEAL_COMPLETED",
      aggregateType: "DEAL",
      aggregateId: "deal-1",
      idempotencyKey: "deal-completed:deal-1",
      payload: { dealId: "deal-1" },
    });
    const dup = await outbox.enqueueEvent({
      eventType: "DEAL_COMPLETED",
      aggregateType: "DEAL",
      aggregateId: "deal-1",
      idempotencyKey: "deal-completed:deal-1",
      payload: { dealId: "deal-1" },
    });
    expect(first.deduplicated).toBe(false);
    expect(dup.deduplicated).toBe(true);
    expect(dup.id).toBe(first.id);

    // 2. Failing event with maxAttempts = 2
    const failing = await outbox.enqueueEvent({
      eventType: "PROPERTY_IMPORTED",
      aggregateType: "PROPERTY",
      aggregateId: "prop-1",
      idempotencyKey: "prop-import:prop-1",
      payload: { propertyId: "prop-1" },
      maxAttempts: 2,
    });

    // Run 1: DEAL_COMPLETED succeeds; PROPERTY_IMPORTED fails (attempt 1 -> still PENDING)
    const run1 = await outbox.processPendingBatch();
    expect(run1).toEqual({ processed: 1, failed: 1, deadLettered: 0 });
    expect(handled).toEqual(["deal-1"]);

    // Run 2: PROPERTY_IMPORTED fails again (attempt 2 == maxAttempts -> DEAD_LETTER)
    const run2 = await outbox.processPendingBatch();
    expect(run2).toEqual({ processed: 0, failed: 0, deadLettered: 1 });

    const [deadRow] = await built.dbConn.db
      .select()
      .from(automationEvents)
      .where(eq(automationEvents.id, failing.id));
    expect(deadRow?.status).toBe("DEAD_LETTER");
    expect(deadRow?.attemptCount).toBe(2);
  });
});

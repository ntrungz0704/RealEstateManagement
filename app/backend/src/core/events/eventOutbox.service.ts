import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import type { SqliteConnection } from "../db/sqlite.js";
import { automationEvents, type AutomationEventRow } from "../db/schema.js";

export type AutomationEventType =
  | "PROPERTY_CREATED"
  | "PROPERTY_IMPORTED"
  | "PROPERTY_IMAGE_DISCOVERED"
  | "CUSTOMER_UPDATED"
  | "VIEWING_COMPLETED"
  | "DEAL_COMPLETED"
  | "COMMISSION_RECEIPT_RECORDED";

export interface EnqueueEventInput {
  eventType: AutomationEventType;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export type EventHandler = (event: AutomationEventRow) => Promise<void>;

/**
 * Persistent local event outbox with idempotency, bounded retry, and dead-letter isolation.
 * Strictly for internal suggestions/metrics; never auto-publishes or auto-merges without human approval.
 */
export class EventOutboxService {
  private readonly handlers = new Map<string, EventHandler>();

  constructor(private readonly dbConn: SqliteConnection) {}

  registerHandler(eventType: AutomationEventType, handler: EventHandler): void {
    this.handlers.set(eventType, handler);
  }

  async enqueueEvent(
    input: EnqueueEventInput,
  ): Promise<{ id: string; deduplicated: boolean }> {
    const [existing] = await this.dbConn.db
      .select({ id: automationEvents.id })
      .from(automationEvents)
      .where(eq(automationEvents.idempotencyKey, input.idempotencyKey))
      .limit(1);

    if (existing) {
      return { id: existing.id, deduplicated: true };
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.dbConn.db.insert(automationEvents).values({
      id,
      eventType: input.eventType,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      idempotencyKey: input.idempotencyKey,
      payloadJson: JSON.stringify(input.payload),
      status: "PENDING",
      attemptCount: 0,
      maxAttempts: Math.max(1, input.maxAttempts ?? 3),
      lastError: null,
      createdAt: now,
      processedAt: null,
    });
    return { id, deduplicated: false };
  }

  async processPendingBatch(limit = 20): Promise<{
    processed: number;
    failed: number;
    deadLettered: number;
  }> {
    const pending = await this.dbConn.db
      .select()
      .from(automationEvents)
      .where(eq(automationEvents.status, "PENDING"))
      .limit(Math.min(Math.max(limit, 1), 100));

    let processed = 0;
    let failed = 0;
    let deadLettered = 0;

    for (const evt of pending) {
      const handler = this.handlers.get(evt.eventType);
      const nextAttempts = evt.attemptCount + 1;
      const now = new Date().toISOString();

      if (!handler) {
        await this.dbConn.db
          .update(automationEvents)
          .set({
            status: "PROCESSED",
            attemptCount: nextAttempts,
            processedAt: now,
          })
          .where(eq(automationEvents.id, evt.id));
        processed++;
        continue;
      }

      try {
        await handler(evt);
        await this.dbConn.db
          .update(automationEvents)
          .set({
            status: "PROCESSED",
            attemptCount: nextAttempts,
            lastError: null,
            processedAt: now,
          })
          .where(eq(automationEvents.id, evt.id));
        processed++;
      } catch (err: unknown) {
        const errCode =
          err instanceof Error ? err.name : "EVENT_HANDLER_ERROR";
        const isDead = nextAttempts >= evt.maxAttempts;
        await this.dbConn.db
          .update(automationEvents)
          .set({
            status: isDead ? "DEAD_LETTER" : "PENDING",
            attemptCount: nextAttempts,
            lastError: errCode,
          })
          .where(eq(automationEvents.id, evt.id));
        if (isDead) deadLettered++;
        else failed++;
      }
    }

    return { processed, failed, deadLettered };
  }
}

import { sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "./schema.js";

const dbQueues = new WeakMap<object, Promise<void>>();

/**
 * Serializes `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` transactions per
 * Drizzle/libSQL database instance to prevent nested transaction conflicts on
 * a single local SQLite connection.
 */
export async function withDbTransaction<T>(
  db: LibSQLDatabase<typeof schema>,
  fn: () => Promise<T>,
): Promise<T> {
  const prev = dbQueues.get(db) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  dbQueues.set(
    db,
    prev.then(() => next),
  );

  await prev;
  try {
    await db.run(sql.raw("BEGIN IMMEDIATE"));
    try {
      const result = await fn();
      await db.run(sql.raw("COMMIT"));
      return result;
    } catch (err) {
      try {
        await db.run(sql.raw("ROLLBACK"));
      } catch {
        // Ignore rollback error if transaction was already aborted
      }
      throw err;
    }
  } finally {
    release();
  }
}

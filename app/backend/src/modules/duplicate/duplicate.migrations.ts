import type { Client } from "@libsql/client";

export async function applyDuplicateMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS duplicate_candidates (
      id TEXT PRIMARY KEY,
      source_property_id TEXT,
      target_property_id TEXT NOT NULL,
      source_record_id TEXT,
      crawl_result_id TEXT,
      score INTEGER NOT NULL,
      tier TEXT NOT NULL,
      signals_json TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS duplicate_merge_history (
      id TEXT PRIMARY KEY,
      candidate_id TEXT,
      source_property_id TEXT,
      target_property_id TEXT NOT NULL,
      source_record_id TEXT,
      previous_target_snapshot_json TEXT NOT NULL,
      previous_source_snapshot_json TEXT,
      previous_source_record_property_id TEXT,
      reassigned_source_record_ids_json TEXT,
      reassigned_source_records_json TEXT,
      merge_owned_mutations_json TEXT,
      status TEXT NOT NULL,
      merged_at TEXT NOT NULL,
      undone_at TEXT,
      undo_reason TEXT,
      created_at TEXT NOT NULL
    )
  `);

  for (const col of [
    "reassigned_source_record_ids_json TEXT",
    "reassigned_source_records_json TEXT",
    "merge_owned_mutations_json TEXT",
  ]) {
    try {
      await client.execute(
        `ALTER TABLE duplicate_merge_history ADD COLUMN ${col}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes("duplicate column name")) {
        throw err;
      }
    }
  }
}

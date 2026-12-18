import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const duplicateCandidates = sqliteTable("duplicate_candidates", {
  id: text("id").primaryKey(),
  sourcePropertyId: text("source_property_id"),
  targetPropertyId: text("target_property_id").notNull(),
  sourceRecordId: text("source_record_id"),
  crawlResultId: text("crawl_result_id"),
  score: integer("score").notNull(),
  tier: text("tier").notNull(), // HIGH | MEDIUM | LOW
  signalsJson: text("signals_json").notNull(),
  status: text("status").notNull(), // PENDING_REVIEW | MERGED | DISMISSED | UNDONE
  reason: text("reason"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const duplicateMergeHistory = sqliteTable("duplicate_merge_history", {
  id: text("id").primaryKey(),
  candidateId: text("candidate_id"),
  sourcePropertyId: text("source_property_id"),
  targetPropertyId: text("target_property_id").notNull(),
  sourceRecordId: text("source_record_id"),
  previousTargetSnapshotJson: text("previous_target_snapshot_json").notNull(),
  previousSourceSnapshotJson: text("previous_source_snapshot_json"),
  previousSourceRecordPropertyId: text("previous_source_record_property_id"),
  reassignedSourceRecordIdsJson: text("reassigned_source_record_ids_json"),
  reassignedSourceRecordsJson: text("reassigned_source_records_json"),
  mergeOwnedMutationsJson: text("merge_owned_mutations_json"),
  status: text("status").notNull(), // MERGED | UNDONE
  mergedAt: text("merged_at").notNull(),
  undoneAt: text("undone_at"),
  undoReason: text("undo_reason"),
  createdAt: text("created_at").notNull(),
});

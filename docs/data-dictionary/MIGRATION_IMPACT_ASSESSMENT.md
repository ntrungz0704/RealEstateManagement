# Migration Impact Assessment (Specification Only — No Migrations Executed)

**Baseline Observed (Read-Only):** `app/backend/data/db/app.sqlite` (`57,204,736` bytes, 5,585 properties) + `pre-nguon1712-import.sqlite` (`385,024` bytes).

## Gap & Storage Recommendations

| ID | Area | Classification | Risk | Proposed Concept | Backward Compatibility & Rollback |
|---|---|---|---|---|---|
| MIG-01 | `price_unit` on `properties` | `SCHEMA_CHANGE_REQUIRED` | P2 | Add nullable `price_unit TEXT DEFAULT 'TOTAL'` to distinguish `TOTAL`, `PER_SQM`, `PER_MONTH`, `NEGOTIABLE`. | 100% backward-compatible additive column; conditional backfill only with source evidence (OD-DATA-05), never overwriting manual edits. |
| MIG-02 | `area_measurement_type` on `properties` | `SCHEMA_CHANGE_REQUIRED` | P2 | Promote `area_measurement_type TEXT DEFAULT 'UNKNOWN'` from JSON to canonical column. | Additive column; future conditional backfill must be idempotent, report updated/skipped/unresolved/failed counts, and never infer from Property type alone (OD-DATA-05). |
| MIG-03 | Field-Level Provenance (OD-DATA-02) | `SCHEMA_CHANGE_REQUIRED` | P1 | Dedicated `property_field_provenance` table (`property_id`, `field_key`, `origin_type`, `source_record_id`, `raw_value`, `manual_override`, `observed_at`). | Additive table; zero impact on existing `properties` queries; full WP-03 backup/restore compatibility. |
| MIG-04 | Source Price & Listing History (OD-DATA-03) | `SCHEMA_CHANGE_REQUIRED` | P2 | Dedicated `source_listing_observations` table (`source_record_id`, `observed_at`, `observed_price_vnd`, `observed_status`, `diff_json`). | Additive append-only table; strictly separated from `property_history` and WP-11C financial ledger. |
| MIG-05 | Unmapped Source Attributes (OD-DATA-01) | `NO_SCHEMA_CHANGE` | P3 | Continue preserving complete raw source payload in `source_records.raw_payload` + `property_features`. | Zero migration needed; add UI inspector in future WP. |
| MIG-06 | No Auto-Overwrite & PII Masking (OD-DATA-04, OD-DATA-06, OD-DATA-07) | `IMPLEMENTATION_POLICY_CHANGE` | P1 | Enforce suggestion-only queue on re-scan/re-import, default PII log masking + explicit export opt-in, and nullable `district` preservation without silent historical rewrites. | Policy/service-layer change; zero destructive DB impact. **No migration or backfill was executed in WP-DATA-01.** |

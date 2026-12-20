# Migration Impact Assessment (Implementation-Ready — Zero Migrations Executed)

**Baseline Observed (Read-Only):** `app/backend/data/db/app.sqlite` (`57,204,736` bytes, 5,585 properties) + `app/backend/data-backups/pre-nguon1712-import.sqlite` (`385,024` bytes).  
**Execution Status:** **SPECIFICATION ONLY** — no schema change, migration, or backfill was executed in WP-DATA-01.

---

## 1. Detailed Assessment of `MIG-01` through `MIG-06`

### `MIG-01` — Add `price_unit` to `properties` (`SCHEMA_CHANGE_REQUIRED` | Risk: P2)
- **Current -> Target:** `properties.price_vnd` (integer, no unit) -> add `price_unit TEXT DEFAULT 'TOTAL'` (`TOTAL`, `PER_SQM`, `PER_MONTH`, `PER_YEAR`, `NEGOTIABLE`).
- **Backfill (OD-DATA-05):** Conditional only for records with verifiable source evidence (e.g., Thiên Khôi `Giá chào` -> `TOTAL`); idempotent; never overwrites manual edits; reports `updated/skipped/unresolved/failed`.
- **Cross-Layer Impact:** API (additive optional field), UI (display unit badge), Search/FTS (`NO IMPACT`), Import/Crawler (populate when source unit is explicit), Backup/Restore (compatible with WP-03 SQLite VACUUM backup).
- **Rollback:** Pre-migration WP-03 backup required. Fully reversible by restoring pre-migration backup (or ignoring column); SQLite `DROP COLUMN` supported in modern SQLite.

### `MIG-02` — Promote `area_measurement_type` to `properties` (`SCHEMA_CHANGE_REQUIRED` | Risk: P2)
- **Current -> Target:** Stored only in `source_records.normalized_payload` JSON -> add `area_measurement_type TEXT DEFAULT 'UNKNOWN'` (`LAND`, `FLOOR`, `USABLE`, `CONSTRUCTION`, `UNKNOWN`).
- **Backfill (OD-DATA-05):** Conditional only from verifiable source evidence (e.g., Thiên Khôi `Diện tích đất` -> `LAND`); never infer solely from `property_type_code`.
- **Cross-Layer Impact:** API/UI (additive), Duplicate TQ-01 (reads canonical column directly instead of JSON parse), Search/FTS (`NO IMPACT`), Backup/Restore (compatible).
- **Rollback:** Restore pre-migration WP-03 backup; zero data loss on existing `area_sqm`.

### `MIG-03` — Dedicated `property_field_provenance` Table (`SCHEMA_CHANGE_REQUIRED` | Risk: P1)
- **Current -> Target:** No per-field provenance -> new additive table (`id`, `property_id`, `field_key`, `origin_type`, `source_record_id`, `raw_value`, `manual_override`, `observed_at`, `verified_at`).
- **Cross-Layer Impact:** API (new provenance sub-payload on Property Detail), UI (origin badges), Search/FTS (`NO IMPACT`), Import/Crawler (write provenance on create/review), Property History (remains separate append-only edit log).
- **Rollback:** `DROP TABLE property_field_provenance` or restore pre-migration backup; reversible without affecting `properties`.

### `MIG-04` — Dedicated `source_listing_observations` Table (`SCHEMA_CHANGE_REQUIRED` | Risk: P2)
- **Current -> Target:** No time-series source price history -> new append-only table (`id`, `source_record_id`, `observed_at`, `observed_price_vnd`, `observed_price_unit`, `observed_status`, `diff_json`).
- **Cross-Layer Impact:** Strictly separated from `property_history` and WP-11C financial/deal tables. Search/FTS (`NO IMPACT`).
- **Rollback:** `DROP TABLE source_listing_observations` or restore pre-migration backup; reversible.

### `MIG-05` — Unmapped Source Attributes Retention (`NO_SCHEMA_CHANGE` | Risk: P3)
- **Current -> Target:** Already preserved in `source_records.raw_payload` + `property_features` (OD-DATA-01).
- **Cross-Layer Impact:** Future UI inspector only; zero schema/migration/rollback risk.

### `MIG-06` — Policy Enforcement: No Auto-Overwrite, PII Masking, Nullable District (`IMPLEMENTATION_POLICY_CHANGE` | Risk: P1)
- **Current -> Target:** Service-layer enforcement of OD-DATA-04 (suggestion-only queue on re-scan/re-import), OD-DATA-06 (default PII log masking + opt-in export), OD-DATA-07 (nullable `district`, no silent historical address rewrite).
- **Cross-Layer Impact:** Backend logger/export/import services; zero DB migration required; rollback via standard code revert.

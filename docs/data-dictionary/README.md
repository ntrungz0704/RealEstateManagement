# WP-DATA-01 — Canonical Property Data Dictionary & Source Mapping Specification

**Status:** Discovery & Specification Only (Zero Implementation / Zero Schema Changes)  
**Inspected Revision:** Branch `fix/wp-08-security-verification` — HEAD `2a8938e21c791d90629bac113d2bb6c79e06ff2e`  
**Date:** 2026-12-20

## Approved Project Owner Decisions Incorporated
- **OD-DATA-01 (APPROVED):** Preserve all source-specific attributes without silently discarding unmapped fields.
- **OD-DATA-02 (APPROVED):** Support field-level provenance (source, raw value, normalized value, extraction method, timestamp, verification, manual override).
- **OD-DATA-03 (APPROVED):** Support observed source price history and listing changes over time, strictly separated from broker manual edits and financial/deal transactions.
- **OD-DATA-04 (APPROVED):** No automatic Property synchronization/overwrite; newly observed values must be reviewable suggestions requiring explicit confirmation.
- **OD-DATA-05 (APPROVED):** Conditional Thiên Khôi backfill only when source/import evidence establishes semantic value; idempotent, never overwrites manual edits, reports updated/skipped/unresolved/failed counts; no actual backfill executed in WP-DATA-01.
- **OD-DATA-06 (APPROVED):** PII masking by default in application/error/debug logs; explicit user selection & disclosure for PII exports; synthetic/anonymized data in docs & fixtures; protected backups.
- **OD-DATA-07 (APPROVED):** Administrative address compatibility — `district` remains nullable, preserve original source address separately from normalized address, never silently rewrite historical addresses or fabricate missing administrative units.

## Document Index
1. [CURRENT_SCHEMA_INVENTORY.md](./CURRENT_SCHEMA_INVENTORY.md) — Actual Drizzle/SQLite schema, relationships, constraints, data flow, and drift audit.
2. [CANONICAL_PROPERTY_DATA_DICTIONARY.md](./CANONICAL_PROPERTY_DATA_DICTIONARY.md) — Complete canonical field catalog across Domains A–L with unknown/null semantics.
3. [SOURCE_TO_CANONICAL_MAPPING.md](./SOURCE_TO_CANONICAL_MAPPING.md) — Thiên Khôi 29-column exact mapping & P1–P4 source coverage matrix.
4. [DATA_QUALITY_ACCEPTANCE_STANDARD.md](./DATA_QUALITY_ACCEPTANCE_STANDARD.md) — Measurable precision/recall targets and 100-listing benchmark design.
5. [MIGRATION_IMPACT_ASSESSMENT.md](./MIGRATION_IMPACT_ASSESSMENT.md) — Storage recommendations, compatibility, and migration risk classification.
6. [OPEN_OWNER_DECISIONS.md](./OPEN_OWNER_DECISIONS.md) — Unresolved business/semantic decisions escalated for Project Owner approval.

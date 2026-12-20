# Approved Project Owner Decisions (WP-DATA-01)

All previously open data decisions have been **formally APPROVED** by the Project Owner for specification closure. No unresolved blocking decisions remain for WP-DATA-01.

## OD-DATA-05 — Conditional Thiên Khôi Backfill
- **Status:** `APPROVED`
- **Policy:**
  - Backfill existing Thiên Khôi records only when source/import evidence establishes the intended semantic value.
  - Do not infer `area_measurement_type` solely from Property type, and do not infer `price_unit` without source mapping/original data evidence.
  - Never overwrite manually edited Property values.
  - Records lacking sufficient evidence remain unresolved and are reported for manual review.
  - Future backfill must be idempotent and report `updated`, `skipped`, `unresolved`, and `failed` counts.
  - **Execution status:** Specification only; no backfill authorized or executed in WP-DATA-01.

## OD-DATA-06 — PII Masking & Export Policy
- **Status:** `APPROVED`
- **Policy:**
  - Mask phone numbers, emails, and identifying personal information by default in application, error, and debug logs; error logs must not dump raw payloads containing PII.
  - Operational database retention for the single-user broker is unchanged.
  - PII export is permitted only when explicitly selected by the user with clear disclosure.
  - Test fixtures and documentation examples must use synthetic or anonymized data; backup files must be protected.
  - **Execution status:** Policy documented only; no logging/export code changes authorized in WP-DATA-01.

## OD-DATA-07 — Administrative Address Compatibility
- **Status:** `APPROVED`
- **Policy:**
  - `district` remains nullable to support Vietnam's merged-ward administrative structure as well as legacy/non-merged addresses.
  - Preserve original source-provided address separately from normalized address.
  - Never silently rewrite historical addresses or fabricate missing administrative units.
  - Future administrative normalization must be a separately controlled process (optionally using administrative codes and effective dates where reliable).
  - **Execution status:** Policy documented only; no schema migration authorized in WP-DATA-01.

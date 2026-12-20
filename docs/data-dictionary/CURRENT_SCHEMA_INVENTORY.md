# Current Schema Inventory & Data Flow Audit

**Source of Truth Inspected:** `app/backend/src/core/db/schema.ts`, `app/backend/src/modules/property/propertyTypeConfig.ts`, `app/backend/src/modules/import/import.presets.ts`, `app/backend/src/modules/collection/collection.service.ts`.

## 1. Property-Related Tables (`app/backend/src/core/db/schema.ts`)

| Table | Purpose | Key Columns & Types | Constraints / Indexes | Soft-Delete |
|---|---|---|---|---|
| `properties` | Canonical broker-managed property | `id` (PK), `code` (UNIQUE `BDS-*`), `title`, `transaction_type` (`SALE`/`RENT`), `property_type_code` (FK), `price_vnd` (int, nullable), `area_sqm` (real, nullable), `availability_status`, `verification_status`, `source_id` (FK), `notes`, `created_at`, `updated_at`, `deleted_at` | `code` UNIQUE; FK `property_type_code -> property_type_configs.code`; FK `source_id -> property_sources.id` | Yes (`deleted_at`) |
| `property_locations` | 1:1 normalized address & geo | `id` (PK), `property_id` (UNIQUE FK), `province`, `district`, `ward`, `street`, `full_address`, `latitude`, `longitude` | `property_id` UNIQUE FK -> `properties.id` | No (parent soft-delete) |
| `property_features` | Flexible key-value attributes | `id` (PK), `property_id` (FK), `field_key`, `field_label`, `field_value`, `value_type` (`TEXT`/`NUMBER`/`BOOLEAN`/`DATE`/`SELECT`) | FK `property_id -> properties.id`; no unit or provenance columns | No |
| `property_media` | Local media metadata | `id` (PK), `property_id` (FK), `media_type`, `category`, `file_name`, `relative_file_path`, `mime_type`, `file_size_bytes`, `checksum_sha256`, `is_primary` | FK `property_id -> properties.id` | No |
| `property_verifications` | 6-group verification matrix | `id` (PK), `property_id` (FK), `verification_group`, `status`, `note`, `verified_at` | UNIQUE (`property_id`, `verification_group`) | No |
| `property_history` | Append-only audit log | `id` (PK), `property_id` (FK), `field_name`, `old_value`, `new_value`, `change_reason`, `changed_at` | Append-only by service convention | No |
| `property_sources` | Source profiles | `id` (PK), `name`, `source_type`, `contact_info`, `notes`, `reliability_score`, `deleted_at` | Soft-delete supported | Yes |
| `source_records` | Source listing snapshots & provenance | `id` (PK), `source_id` (FK), `property_id` (nullable FK), `external_url`, `raw_payload` (JSON text), `normalized_payload` (JSON text), `status`, `created_at`, `updated_at` | Preserves raw & normalized JSON; no dedicated `source_listing_id` column (stored inside JSON / `property_features`) | No |

## 2. Canonical Property Types (`propertyTypeConfig.ts`)
Verified 12 canonical types across 5 category groups (`RESIDENTIAL`, `LAND`, `COMMERCIAL`, `INDUSTRIAL`, `OTHER`):
`TOWNHOUSE`, `VILLA`, `APARTMENT`, `SHOPHOUSE`, `RESIDENTIAL_LAND`, `PROJECT_LAND`, `AGRICULTURAL_LAND`, `OFFICE`, `RETAIL_SPACE`, `WAREHOUSE_FACTORY`, `SERVICED_APARTMENT`, `OTHER_PROPERTY`.

## 3. Data Flow & Observed Gaps
- **Live Data Count (Read-Only):** `app/backend/data/db/app.sqlite` (`57,204,736` bytes) holds 5,585 properties (5,584 Thiên Khôi + 1 sample).
- **Gap 1 (Discarded Derived Column):** Thiên Khôi column `"Đơn giá / m2"` is mapped to `""` (discarded on import; recomputed dynamically as `unitPricePerSqm`).
- **Gap 2 (No Field-Level Provenance Table):** `property_features` and `properties` lack per-field `origin_type`, `source_record_id`, `manual_override`, and `observed_at` metadata (required by OD-DATA-02).
- **Gap 3 (No Dedicated Source Price History):** `property_history` tracks broker edits on `properties`, not time-series source listing price observations (required by OD-DATA-03).
- **Gap 4 (Price & Area Semantics):** `price_vnd` is a single nullable integer without explicit `price_unit` (`TOTAL`, `PER_SQM`, `PER_MONTH`, `NEGOTIABLE`); `area_sqm` relies on optional custom field `area_measurement_type` inside `source_records.normalized_payload`.

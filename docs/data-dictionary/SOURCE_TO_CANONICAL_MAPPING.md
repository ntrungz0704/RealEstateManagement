# Source-to-Canonical Mapping Specification (Implementation-Ready)

## 1. P0: Thiên Khôi 29-Column Mapping (`app/backend/src/modules/import/import.presets.ts`)

> **Conditional Backfill Policy (OD-DATA-05 — APPROVED, NOT EXECUTED):** Only records with verifiable Thiên Khôi import evidence (`thienkhoi-29col-v1` / `source_records`) are eligible for future idempotent backfill of `area_measurement_type = 'LAND'` (from `Diện tích đất`) and `price_unit = 'TOTAL'` (from `Giá chào`). Manual edits are never overwritten; backfill must report `updated / skipped / unresolved / failed` counts.

| # | Source Column | Canonical Target | Disposition | Transformation & Unit | Validation | Provenance & Limitations |
|---|---|---|---|---|---|---|
| 1 | `Mã CRM` | `custom:legacy_crm_code` | `NORMALIZED` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 2 | `Mã nguồn Thiên Khôi` | `custom:source_code` | `EXACT` | Trim string | Required; dedup key `(source_id, source_code)` | `SOURCE_PROVIDED`; existing key -> `SKIP` (OD-10A-02) |
| 3 | `Tiêu đề` | `properties.title` | `EXACT` | Unicode NFC trim | Required, non-empty | `SOURCE_PROVIDED` |
| 4 | `Loại giao dịch` | `properties.transaction_type` | `NORMALIZED` | Map Vietnamese -> `SALE` / `RENT` | Must be valid enum | `SYSTEM_NORMALIZED` |
| 5 | `Loại BĐS` | `properties.property_type_code` | `NORMALIZED` | Map -> 12 canonical codes | Must exist in `property_type_configs` | `SYSTEM_NORMALIZED` |
| 6 | `Giá chào` | `properties.price_vnd` | `NORMALIZED` | Parse `tỷ`/`triệu` -> Integer VND | Integer >= 0, no float | Eligible for conditional `price_unit='TOTAL'` backfill (OD-DATA-05) |
| 7 | `Đơn giá / m2` | *(None — `""`)* | `UNSUPPORTED` | Not imported; computed dynamically as `unitPricePerSqm` | N/A | Raw value preserved in `source_records.raw_payload` only (OD-DATA-01) |
| 8 | `Diện tích đất` | `properties.area_sqm` | `NORMALIZED` | Strip `m²`/`m2`, parse decimal | Positive > 0 | Eligible for conditional `area_measurement_type='LAND'` backfill (OD-DATA-05) |
| 9 | `Diện tích sàn` | `custom:floor_area_sqm` | `NORMALIZED` | Strip `m²`, parse decimal | Positive > 0 or `NULL` | `SOURCE_PROVIDED` |
| 10 | `Mặt tiền` | `custom:frontage_m` | `NORMALIZED` | Strip `m`, parse decimal | Positive > 0 or `NULL` | `SOURCE_PROVIDED` |
| 11 | `Chiều sâu` | `custom:depth_m` | `NORMALIZED` | Strip `m`, parse decimal | Positive > 0 or `NULL` | `SOURCE_PROVIDED` |
| 12 | `Số tầng` | `custom:floors` | `NORMALIZED` | Strip `tầng`, parse integer | Integer >= 0 or `NULL` | `SOURCE_PROVIDED` |
| 13 | `Phòng ngủ` | `custom:bedrooms` | `NORMALIZED` | Parse integer | Integer >= 0 or `NULL` | `SOURCE_PROVIDED` |
| 14 | `WC` | `custom:bathrooms` | `NORMALIZED` | Parse integer | Integer >= 0 or `NULL` | `SOURCE_PROVIDED` |
| 15 | `Trạng thái` | `properties.availability_status` | `NORMALIZED` | Map -> 6 canonical availability states | Valid enum | Source status ≠ internal availability |
| 16 | `Tags nguồn` | `custom:source_tags` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 17 | `Loại nguồn` | `custom:source_category` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 18 | `Người quản lý` | `custom:owner_manager_info` | `EXACT` | Trim string | **PII** (OD-DATA-06) | Mask in logs; opt-in export |
| 19 | `Trích thưởng` | `custom:commission_info` | `EXACT` | Trim string | Reference text only | Not financial ledger (WP-11C) |
| 20 | `Thời gian niêm yết` | `custom:listed_at_raw` | `EXACT` | Raw string | Optional text | Preserved raw |
| 21 | `Tỉnh/thành` | `property_locations.province` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 22 | `Phường/xã` | `property_locations.ward` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 23 | `Khu vực` | `property_locations.district` | `AMBIGUOUS` | Stored as-is; may contain merged ward+city | Nullable (OD-DATA-07) | UI normalizes display; raw preserved |
| 24 | `Số nhà` | `custom:street_number` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 25 | `Đường` | `custom:street_name` | `EXACT` | Trim string | Optional text | `SOURCE_PROVIDED` |
| 26 | `Địa chỉ chi tiết` | `property_locations.full_address` | `EXACT` | Trim string | Optional text | Original source address preserved (OD-DATA-07) |
| 27 | `Pháp lý / Đặc điểm / Ghi chú (Chi tiết)` | `properties.notes` | `EXACT` | Trim string | Optional text | Legal claims = `UNVERIFIED` |
| 28 | `URL nguồn` | `source_records.external_url` | `EXACT` | HTTP/HTTPS trim | Valid URL or `NULL` | Provenance link |
| 29 | `Thời điểm quét` | `custom:scraped_at` | `EXACT` | Raw timestamp string | Optional text | Observation timestamp |

**Summary:** `15 EXACT`, `12 NORMALIZED`, `1 AMBIGUOUS` (`Khu vực`), `1 UNSUPPORTED` (`Đơn giá / m2`) = **29 / 29**.

---

## 2. P1–P4 Source Coverage & Future Inspection Checklist

| Priority | Source | Adapter Status | Mapping Status | Required Inspection Checklist (Future WP-SRC) |
|---|---|---|---|---|
| P1 | Batdongsan.com.vn | Generic HTML fallback only | `UNKNOWN` | Inspect legal ToS, JSON-LD/HTML structure, price/unit semantics, area type, listing ID format, 100-sample benchmark |
| P2 | Nhà Tốt | Generic HTML fallback only | `UNKNOWN` | Same 6-item inspection checklist |
| P3 | Alonhadat.com.vn | Generic HTML fallback only | `UNKNOWN` | Same 6-item inspection checklist |
| P4 | Muaban.net | Generic HTML fallback only | `UNKNOWN` | Same 6-item inspection checklist |

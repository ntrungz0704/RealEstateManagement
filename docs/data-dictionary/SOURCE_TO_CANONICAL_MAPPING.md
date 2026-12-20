# Source-to-Canonical Mapping Specification

## 1. P0: Thiên Khôi 29-Column Mapping (`app/backend/src/modules/import/import.presets.ts`)

> **Conditional Backfill Eligibility (OD-DATA-05 — APPROVED, NOT EXECUTED):** Only rows with verifiable Thiên Khôi import evidence (`source_records` / `thienkhoi-29col-v1`) are eligible for future idempotent backfill of `area_measurement_type = 'LAND'` (from column `Diện tích đất`) and `price_unit = 'TOTAL'` (from column `Giá chào`), strictly protecting manually edited values and reporting `updated / skipped / unresolved / failed` counts. No backfill has been executed in WP-DATA-01.

| # | Source Column (Thiên Khôi CSV) | Canonical / Storage Target | Status | Transformation / Notes |
|---|---|---|---|---|
| 1 | `Mã CRM` | `custom:legacy_crm_code` | `NORMALIZED` | Trimmed string in `property_features` |
| 2 | `Mã nguồn Thiên Khôi` | `custom:source_code` | `EXACT` | Required dedup key `(source_id, source_code)` |
| 3 | `Tiêu đề` | `properties.title` | `EXACT` | Required, trimmed |
| 4 | `Loại giao dịch` | `properties.transaction_type` | `NORMALIZED` | Mapped to `SALE` / `RENT` |
| 5 | `Loại BĐS` | `properties.property_type_code` | `NORMALIZED` | Mapped to 12 canonical codes |
| 6 | `Giá chào` | `properties.price_vnd` | `NORMALIZED` | Parsed to integer VND |
| 7 | `Đơn giá / m2` | *(Discarded — `""`)* | `UNSUPPORTED` | Recomputed dynamically as `unitPricePerSqm` |
| 8 | `Diện tích đất` | `properties.area_sqm` | `NORMALIZED` | Parsed positive float (m²) |
| 9 | `Diện tích sàn` | `custom:floor_area_sqm` | `NORMALIZED` | Stored in `property_features` |
| 10 | `Mặt tiền` | `custom:frontage_m` | `NORMALIZED` | Unit suffix stripped (`m`) |
| 11 | `Chiều sâu` | `custom:depth_m` | `NORMALIZED` | Unit suffix stripped (`m`) |
| 12 | `Số tầng` | `custom:floors` | `NORMALIZED` | Unit suffix stripped (`tầng`) |
| 13 | `Phòng ngủ` | `custom:bedrooms` | `NORMALIZED` | Integer in `property_features` |
| 14 | `WC` | `custom:bathrooms` | `NORMALIZED` | Integer in `property_features` |
| 15 | `Trạng thái` | `properties.availability_status` | `NORMALIZED` | Mapped to canonical availability enum |
| 16 | `Tags nguồn` | `custom:source_tags` | `EXACT` | Preserved in `property_features` |
| 17 | `Loại nguồn` | `custom:source_category` | `EXACT` | Preserved in `property_features` |
| 18 | `Người quản lý` | `custom:owner_manager_info` | `EXACT` | PII — preserved in `property_features` |
| 19 | `Trích thưởng` | `custom:commission_info` | `EXACT` | Reference string (not financial ledger) |
| 20 | `Thời gian niêm yết` | `custom:listed_at_raw` | `EXACT` | Raw timestamp string preserved |
| 21 | `Tỉnh/thành` | `property_locations.province` | `EXACT` | Trimmed string |
| 22 | `Phường/xã` | `property_locations.ward` | `EXACT` | Trimmed string |
| 23 | `Khu vực` | `property_locations.district` | `AMBIGUOUS` | May contain merged ward+city string; UI normalizes |
| 24 | `Số nhà` | `custom:street_number` | `EXACT` | Preserved in `property_features` |
| 25 | `Đường` | `custom:street_name` | `EXACT` | Preserved in `property_features` |
| 26 | `Địa chỉ chi tiết` | `property_locations.full_address` | `EXACT` | Preserved in `property_locations` |
| 27 | `Pháp lý / Đặc điểm / Ghi chú (Chi tiết)` | `properties.notes` | `EXACT` | Full text preserved |
| 28 | `URL nguồn` | `source_records.external_url` | `EXACT` | Provenance link |
| 29 | `Thời điểm quét` | `custom:scraped_at` | `EXACT` | Observation timestamp |

## 2. Other Priority Sources (P1–P4)

| Priority | Source | Adapter Status | Field Mapping Status | Notes |
|---|---|---|---|---|
| P1 | Batdongsan.com.vn | Not implemented (Generic HTML fallback only) | `UNKNOWN` | Not inspected; no site-specific selectors claimed |
| P2 | Nhà Tốt | Not implemented (Generic HTML fallback only) | `UNKNOWN` | Not inspected |
| P3 | Alonhadat.com.vn | Not implemented (Generic HTML fallback only) | `UNKNOWN` | Not inspected |
| P4 | Muaban.net | Not implemented (Generic HTML fallback only) | `UNKNOWN` | Not inspected |

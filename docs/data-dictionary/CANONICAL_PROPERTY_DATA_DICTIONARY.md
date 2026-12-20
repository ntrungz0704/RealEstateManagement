# Canonical Property Data Dictionary (42 Individual Fields — Domains A–L)

## 1. Null, Unknown, Origin & Policy Semantics
- `NULL`: No value currently recorded.
- `UNKNOWN`: Source value exists but is ambiguous/unparseable; never fabricated.
- `NOT_APPLICABLE`: Field does not apply to this canonical Property type.
- `NOT_PROVIDED`: Source did not include this field.
- `UNVERIFIED`: Value recorded from source/entry but not yet verified by broker.
- **Value Origin (OD-DATA-02):** `SOURCE_PROVIDED` | `USER_ENTERED` | `SYSTEM_NORMALIZED` | `SYSTEM_DERIVED` | `MANUALLY_VERIFIED`.
- **Nullable `district` (OD-DATA-07):** `property_locations.district` remains nullable; original source address preserved separately from normalized address; never silently rewrite historical addresses.
- **PII Policy (OD-DATA-06):** Contact/poster fields (`contact_name`, `contact_phone`, `contact_email`, `owner_manager_info`) are PII — masked by default in logs, explicit opt-in required for export.

---

## 2. Standard 18-Dimension Metadata Contract
Every canonical field below conforms to the 18 metadata dimensions:
`(1) field_key, (2) Vietnamese label, (3) Domain, (4) Business definition, (5) Data type, (6) Unit/Currency, (7) Cardinality (1:1 or 1:N), (8) Applicable Property types (see Section 4 Matrix), (9) Requiredness, (10) Source mapping (see SOURCE_TO_CANONICAL_MAPPING.md), (11) Normalization rule, (12) Validation rule, (13) Null/unknown semantics (Section 1), (14) Provenance requirement (OD-DATA-02), (15) Verification policy (6-group matrix; source claims = UNVERIFIED), (16) Manual edit policy (OD-DATA-04: protected from auto-overwrite), (17) Derived/Computed status, (18) Storage target & status (CURRENT / PROPOSED / DERIVED)`.

---

## 3. Complete Individual Canonical Field Catalog (42 Fields)

| # | Domain | `field_key` | Vietnamese Label | Type / Unit | Card. | Req. | Normalization & Validation | Derived | Storage & Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | A | `property_id` | ID nội bộ | UUID | 1:1 | Req | System UUID v4 | No | `properties.id` (`CURRENT`) |
| 2 | A | `property_code` | Mã BĐS | String (`BDS-*`) | 1:1 | Req | Sequential unique `BDS-XXXX` | No | `properties.code` (`CURRENT`) |
| 3 | A | `source_listing_id` | Mã tin gốc | String | 1:N | Opt | Trim; unique per `(source_id, source_code)` | No | `property_features:source_code` (`CURRENT`) / `source_records` (`PROPOSED`) |
| 4 | A | `source_url` | URL nguồn gốc | URL | 1:N | Opt | HTTP/HTTPS only, strip hash, max 2048 | No | `source_records.external_url` (`CURRENT`) |
| 5 | A | `title` | Tiêu đề BĐS | String | 1:1 | Req | Unicode NFC trim, non-empty | No | `properties.title` (`CURRENT`) |
| 6 | A | `first_observed_at` | Thời điểm quan sát đầu | ISO Datetime | 1:N | Cond | Server UTC ISO-8601 | No | `source_records.created_at` (`CURRENT`) |
| 7 | A | `last_observed_at` | Thời điểm quan sát cuối | ISO Datetime | 1:N | Cond | Server UTC ISO-8601 | No | `source_records.updated_at` (`CURRENT`) |
| 8 | B | `transaction_type` | Loại giao dịch | Enum (`SALE`,`RENT`) | 1:1 | Req | Canonical enum only | No | `properties.transaction_type` (`CURRENT`) |
| 9 | B | `property_type_code` | Loại hình BĐS | Enum (12 types) | 1:1 | Req | Must exist in `property_type_configs` | No | `properties.property_type_code` (`CURRENT`) |
| 10 | B | `source_category_raw` | Phân loại gốc | String | 1:N | Opt | Preserve raw string | No | `property_features:source_category` (`CURRENT`) |
| 11 | B | `project_name` | Tên dự án | String | 1:1 | Cond | Trim; applicable to project/apt/villa | No | `property_features:project_name` (`PROPOSED`) |
| 12 | C | `price_vnd` | Giá chào (VND) | Integer (VND) | 1:1 | Opt | Integer >= 0, no floats; `NULL` if unknown | No | `properties.price_vnd` (`CURRENT`) |
| 13 | C | `price_unit` | Đơn vị giá | Enum (`TOTAL`,`PER_SQM`,`PER_MONTH`,`PER_YEAR`,`NEGOTIABLE`) | 1:1 | Cond | Never infer without source evidence | No | `properties.price_unit` (`PROPOSED`) |
| 14 | C | `unit_price_per_sqm` | Đơn giá / m² | Integer (VND/m²) | 1:1 | Opt | `round(price_vnd / area_sqm)` when `TOTAL` | **Yes** | Derived (`DERIVED`) |
| 15 | C | `negotiable` | Có thương lượng | Boolean | 1:1 | Opt | Strict boolean or `NULL` | No | `property_features:negotiable` (`PROPOSED`) |
| 16 | C | `deposit_requested_vnd` | Tiền cọc yêu cầu | Integer (VND) | 1:1 | Cond | Rent reference only; never ledger cash | No | `property_features:deposit_requested` (`PROPOSED`) |
| 17 | D | `area_sqm` | Diện tích chính | Decimal (m²) | 1:1 | Opt | Positive > 0, max 2 decimals | No | `properties.area_sqm` (`CURRENT`) |
| 18 | D | `area_measurement_type` | Loại diện tích | Enum (`LAND`,`FLOOR`,`USABLE`,`CONSTRUCTION`,`UNKNOWN`) | 1:1 | Cond | Never infer from Property type alone | No | `properties.area_measurement_type` (`PROPOSED`) |
| 19 | D | `floor_area_sqm` | Diện tích sàn | Decimal (m²) | 1:1 | Opt | Positive > 0 | No | `property_features:floor_area_sqm` (`CURRENT`) |
| 20 | D | `frontage_m` | Mặt tiền | Decimal (m) | 1:1 | Opt | Strip `m`, positive > 0 | No | `property_features:frontage_m` (`CURRENT`) |
| 21 | D | `depth_m` | Chiều sâu | Decimal (m) | 1:1 | Opt | Strip `m`, positive > 0 | No | `property_features:depth_m` (`CURRENT`) |
| 22 | D | `road_width_m` | Đường trước nhà | Decimal (m) | 1:1 | Opt | Positive > 0 | No | `property_features:road_width_m` (`PROPOSED`) |
| 23 | E | `province` | Tỉnh / Thành phố | String | 1:1 | Opt | Trim, preserve Unicode | No | `property_locations.province` (`CURRENT`) |
| 24 | E | `district` | Quận / Huyện | String | 1:1 | Opt | **Nullable (OD-DATA-07)**; never fabricate | No | `property_locations.district` (`CURRENT`) |
| 25 | E | `ward` | Phường / Xã | String | 1:1 | Opt | Trim, preserve Unicode | No | `property_locations.ward` (`CURRENT`) |
| 26 | E | `street` | Tên đường | String | 1:1 | Opt | Trim | No | `property_locations.street` (`CURRENT`) |
| 27 | E | `full_address` | Địa chỉ đầy đủ | String | 1:1 | Opt | Preserve original; normalize separately | No | `property_locations.full_address` (`CURRENT`) |
| 28 | E | `latitude` | Vĩ độ | Decimal | 1:1 | Opt | Range `[-90, 90]` | No | `property_locations.latitude` (`CURRENT`) |
| 29 | E | `longitude` | Kinh độ | Decimal | 1:1 | Opt | Range `[-180, 180]` | No | `property_locations.longitude` (`CURRENT`) |
| 30 | F | `bedrooms` | Số phòng ngủ | Integer | 1:1 | Opt | Integer >= 0 | No | `property_features:bedrooms` (`CURRENT`) |
| 31 | F | `bathrooms` | Số WC | Integer | 1:1 | Opt | Integer >= 0 | No | `property_features:bathrooms` (`CURRENT`) |
| 32 | F | `floors` | Số tầng | Integer | 1:1 | Opt | Strip `tầng`, integer >= 0 | No | `property_features:floors` (`CURRENT`) |
| 33 | F | `direction` | Hướng nhà | Enum (8 directions) | 1:1 | Opt | Canonical Vietnamese direction | No | `property_features:direction` (`CURRENT`) |
| 34 | G | `legal_status` | Pháp lý | Enum / String | 1:1 | Opt | Source claim = `UNVERIFIED` until checked | No | `property_features:legal_status` (`CURRENT`) |
| 35 | H | `notes` | Mô tả / Ghi chú | Text | 1:1 | Opt | Canonical broker/listing notes | No | `properties.notes` (`CURRENT`) |
| 36 | I | `owner_manager_info` | Đầu chủ / Quản lý | String (**PII**) | 1:1 | Opt | Masked in logs (OD-DATA-06) | No | `property_features:owner_manager_info` (`CURRENT`) |
| 37 | I | `contact_phone` | SĐT liên hệ | String (**PII**) | 1:N | Opt | Masked in logs; opt-in export (OD-DATA-06) | No | `source_records.raw_payload` (`CURRENT`) |
| 38 | J | `remote_image_urls` | URL ảnh nguồn | JSON Array | 1:N | Opt | Metadata only; **no auto-download (OD-08-04)** | No | `source_records.raw_payload` (`CURRENT`) |
| 39 | K | `availability_status` | Trạng thái khả dụng | Enum (6 states) | 1:1 | Req | Internal broker status ≠ source listing status | No | `properties.availability_status` (`CURRENT`) |
| 40 | K | `verification_status` | Trạng thái xác minh | Enum (4 states) | 1:1 | Req | Derived from 6 verification groups | No | `properties.verification_status` (`CURRENT`) |
| 41 | L | `field_provenance` | Nguồn gốc theo trường | Relation | 1:N | Opt | `origin_type`, `source_record_id`, `manual_override` | No | `property_field_provenance` (`PROPOSED`) |
| 42 | L | `source_price_observation` | Lịch sử giá nguồn | Relation | 1:N | Opt | Append-only source observations (OD-DATA-03) | No | `source_listing_observations` (`PROPOSED`) |

---

## 4. 12-Property-Type Applicability Matrix
Legend: `A` = Applicable, `C` = Conditionally Applicable, `N` = Not Applicable.

| Field Group | TOWN | VILL | APT | SHOP | RES_L | PROJ_L | AGR_L | OFF | RET | WH_F | S_APT | OTHER |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Identity, Classification, Price, Address, Ops, Provenance | A | A | A | A | A | A | A | A | A | A | A | A |
| `area_sqm`, `area_measurement_type` | A | A | A | A | A | A | A | A | A | A | A | A |
| `floor_area_sqm`, `floors` | A | A | C | A | N | N | N | A | C | A | A | C |
| `frontage_m`, `depth_m`, `road_width_m` | A | A | N | A | A | A | A | C | A | A | C | C |
| `bedrooms`, `bathrooms` | A | A | A | A | N | N | N | C | C | C | A | C |
| `project_name` | C | C | A | C | C | A | N | C | C | C | C | C |
| `deposit_requested_vnd` | C | C | C | C | N | N | N | C | C | C | C | C |

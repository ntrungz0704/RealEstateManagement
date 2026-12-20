# Canonical Property Data Dictionary (Domains A–L)

## 1. Null, Unknown, Origin & Policy Semantics
- `NULL`: No value currently recorded.
- `UNKNOWN`: Source value exists but is ambiguous or unparseable; must never be fabricated.
- `NOT_APPLICABLE`: Field does not apply to the property's canonical type (e.g., `floors` for `RESIDENTIAL_LAND`).
- `NOT_PROVIDED`: Source did not include this field.
- `UNVERIFIED`: Value recorded from source or entry but not yet verified by broker.
- **Value Origin Distinction (OD-DATA-02):** Every canonical field distinguishes `SOURCE_PROVIDED`, `USER_ENTERED`, `SYSTEM_NORMALIZED`, `SYSTEM_DERIVED`, and `MANUALLY_VERIFIED`.
- **Nullable `district` (OD-DATA-07):** `property_locations.district` remains nullable; original source address is preserved separately from normalized address; historical addresses are never silently rewritten.
- **PII Classification (OD-DATA-06):** Contact/poster fields (`contact_name`, `contact_phone`, `contact_email`, `owner_manager_info`) are PII — masked by default in logs, opt-in only for exports.

## 2. Canonical Field Catalog (Domains A–L)

| Domain | `field_key` | Vietnamese Label | Data Type / Unit | Requiredness | Storage Strategy | PII | Backward Compat |
|---|---|---|---|---|---|---|---|
| **A. Identity** | `property_id` | ID nội bộ | UUID string | Required | Existing column (`properties.id`) | No | Existing |
| **A. Identity** | `property_code` | Mã BĐS | String (`BDS-*`) | Required | Existing column (`properties.code`) | No | Existing |
| **A. Identity** | `source_listing_id` | Mã tin gốc | String | Optional | Proposed column on `source_records` (currently in `property_features:source_code`) | No | Proposed |
| **A. Identity** | `source_url` | URL nguồn gốc | URL string | Optional | Existing column (`source_records.external_url`) | No | Existing |
| **A. Identity** | `title` | Tiêu đề BĐS | String | Required | Existing column (`properties.title`) | No | Existing |
| **A. Identity** | `first_observed_at` / `last_observed_at` | Thời điểm quan sát đầu/cuối | ISO Datetime | Conditional | Existing (`source_records.created_at`/`updated_at`) | No | Existing |
| **B. Classification** | `transaction_type` | Loại giao dịch | Enum (`SALE`, `RENT`) | Required | Existing column (`properties.transaction_type`) | No | Existing |
| **B. Classification** | `property_type_code` | Loại hình BĐS | Enum (12 canonical types) | Required | Existing column (`properties.property_type_code`) | No | Existing |
| **B. Classification** | `source_category_raw` | Phân loại gốc từ nguồn | String | Optional | Flexible feature / `source_records.raw_payload` | No | Existing |
| **B. Classification** | `project_name` | Tên dự án | String | Conditional | Flexible feature (`property_features`) | No | Proposed |
| **C. Price** | `price_vnd` | Giá chào (VND) | Integer (VND) | Optional | Existing column (`properties.price_vnd`) | No | Existing |
| **C. Price** | `price_unit` | Đơn vị giá | Enum (`TOTAL`, `PER_SQM`, `PER_MONTH`, `PER_YEAR`, `NEGOTIABLE`) | Conditional | Proposed canonical column | No | Proposed |
| **C. Price** | `unit_price_per_sqm` | Đơn giá / m² | Integer (VND/m²) | Derived | Derived (not persisted) | No | Existing |
| **C. Price** | `negotiable` | Có thương lượng | Boolean | Optional | Flexible feature | No | Proposed |
| **D. Area** | `area_sqm` | Diện tích chính | Decimal (m²) | Optional | Existing column (`properties.area_sqm`) | No | Existing |
| **D. Area** | `area_measurement_type` | Loại diện tích | Enum (`LAND`, `FLOOR`, `USABLE`, `CONSTRUCTION`, `UNKNOWN`) | Conditional | Proposed canonical column (currently custom field) | No | Proposed |
| **D. Area** | `floor_area_sqm`, `frontage_m`, `depth_m`, `road_width_m` | DT sàn / Mặt tiền / Chiều sâu / Đường trước nhà | Decimal (m² / m) | Optional | Flexible features (`property_features`) | No | Existing |
| **E. Location** | `province`, `district`, `ward`, `street`, `full_address` | Tỉnh/TP, Quận/Huyện, Phường/Xã, Đường, Địa chỉ đầy đủ | String | Optional | Existing relation (`property_locations`) | No | Existing |
| **E. Location** | `latitude`, `longitude` | Vĩ độ / Kinh độ | Decimal | Optional | Existing relation (`property_locations`) | No | Existing |
| **F. Structure** | `bedrooms`, `bathrooms`, `floors`, `direction`, `furnishing_status`, `elevator`, `parking` | PN, WC, Số tầng, Hướng, Nội thất, Thang máy, Chỗ đậu xe | Int / Enum / Bool | Optional | Flexible features (`property_features`) | No | Existing |
| **G. Legal** | `legal_status`, `land_use_purpose`, `planning_status`, `mortgage_status` | Pháp lý, Mục đích SDĐ, Quy hoạch, Thế chấp | Enum / String | Optional | Flexible features + `property_verifications` (`LEGAL_STATUS`) | No | Existing |
| **H. Description** | `notes` / `raw_description` | Mô tả / Ghi chú | Text | Optional | `properties.notes` (canonical) & `source_records.raw_payload` (raw) | No | Existing |
| **I. Contact (PII)** | `contact_name`, `contact_phone`, `contact_email`, `owner_manager_info` | Tên người đăng, SĐT, Email, Đầu chủ | String | Optional | `source_records.raw_payload` / `property_features` | **YES (PII)** | Existing |
| **J. Media** | `remote_image_urls`, `media_type`, `checksum_sha256` | URL ảnh nguồn / Media local | JSON / Relation | Optional | `source_records.raw_payload` (remote URLs; no auto-download) & `property_media` (local uploads) | No | Existing |
| **K. Operations** | `availability_status`, `verification_status` | Trạng thái khả dụng / Xác minh | Enum | Required | Existing columns (`properties`) | No | Existing |
| **L. Provenance** | `origin_type`, `source_record_id`, `manual_override`, `observed_at`, `suggested_value` | Nguồn gốc trường, Ghi đè thủ công, Đề xuất thay đổi | Enum / FK / Bool / Datetime | Proposed | Proposed dedicated `property_field_provenance` & `source_listing_observations` tables | No | Proposed |

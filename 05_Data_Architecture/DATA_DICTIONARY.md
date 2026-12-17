# DATA DICTIONARY — Từ điển dữ liệu (MVP Scope)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Sử dụng kiểu dữ liệu logic, chưa gắn với hệ quản trị CSDL cụ thể; đồng bộ với [DOMAIN_MODEL.md](file:///e:/RealEstateManagement/05_Data_Architecture/DOMAIN_MODEL.md) và [ERD.md](file:///e:/RealEstateManagement/05_Data_Architecture/ERD.md))

---

## 1. Property Domain

### 1.1. `Property`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính duy nhất của BĐS. |
| `Code` | `String(32)` | Yes | Auto-generated | Unique | Mã quản lý nội bộ ngắn gọn (ví dụ: `BDS-0001`). |
| `Title` | `String(255)` | Yes | — | Min length 3 | Tiêu đề mô tả ngắn gọn BĐS. |
| `TransactionType` | `Enum` | Yes | `SALE` | `SALE`, `RENT` *(OQ-05)* | Loại hình giao dịch (Bán / Cho thuê). |
| `PropertyType` | `String(64)` | Yes | — | Non-empty | Loại hình BĐS (nhà phố, căn hộ, đất nền...). |
| `PriceVnd` | `Decimal(18,0)` | No | `null` | `>= 0` | Giá BĐS chuẩn hóa theo VND (`null` nếu giá thỏa thuận). |
| `AreaSqm` | `Decimal(10,2)` | No | `null` | `> 0` | Diện tích chuẩn hóa theo m². |
| `Status` | `Enum` | Yes | `AVAILABLE` | Enum `PropertyStatus` *(OQ-09)* | Trạng thái hiện tại của BĐS. |
| `OverallVerificationStatus` | `Enum` | Yes | `UNVERIFIED` | `UNVERIFIED`, `PARTIAL`, `VERIFIED` | Trạng thái xác minh tổng thể. |
| `Notes` | `Text` | No | `""` | — | Ghi chú tự do của người quản lý. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo hồ sơ. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật gần nhất. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Thời điểm xóa mềm (Soft Delete). |

### 1.2. `PropertyLocation`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id`, Unique | Liên kết 1:1 với BĐS. |
| `Province` | `String(100)` | No | `null` | — | Tỉnh / Thành phố chuẩn hóa. |
| `District` | `String(100)` | No | `null` | — | Quận / Huyện chuẩn hóa. |
| `Ward` | `String(100)` | No | `null` | — | Phường / Xã chuẩn hóa. |
| `Street` | `String(150)` | No | `null` | — | Tên đường. |
| `FullAddress` | `String(500)` | No | `null` | — | Địa chỉ đầy đủ hiển thị. |
| `Latitude` | `Decimal(9,6)` | No | `null` | `-90` đến `90` | Vĩ độ (nếu có). |
| `Longitude` | `Decimal(9,6)` | No | `null` | `-180` đến `180` | Kinh độ (nếu có). |

### 1.3. `PropertyFeature` (Custom Fields)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS sở hữu thuộc tính. |
| `FieldKey` | `String(64)` | Yes | — | Alphanumeric/snake_case | Mã định danh trường tùy chỉnh. |
| `FieldLabel` | `String(128)` | Yes | — | Non-empty | Tên hiển thị của trường. |
| `FieldValue` | `Text` | No | `null` | Theo `ValueType` | Giá trị lưu trữ. |
| `ValueType` | `Enum` | Yes | `TEXT` | `TEXT`, `NUMBER`, `BOOLEAN`, `DATE`, `SELECT` | Kiểu dữ liệu của trường tùy chỉnh. |

### 1.4. `PropertyVerification`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS được xác minh. |
| `VerificationGroup` | `String(64)` | Yes | — | Unique cùng `PropertyId` | Nhóm thông tin (Giá, Pháp lý, Hiện trạng, Nguồn...). |
| `Status` | `Enum` | Yes | `UNVERIFIED` | `UNVERIFIED`, `VERIFIED`, `ISSUE_FOUND` | Trạng thái xác minh của nhóm. |
| `Note` | `Text` | No | `""` | — | Ghi chú kiểm chứng. |
| `VerifiedAt` | `DateTime` | No | `null` | ISO 8601 | Thời điểm xác minh gần nhất. |

### 1.5. `PropertyHistory`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS có thay đổi. |
| `FieldName` | `String(64)` | Yes | — | Non-empty | Tên trường quan trọng bị thay đổi. |
| `OldValue` | `Text` | No | `null` | — | Giá trị trước thay đổi. |
| `NewValue` | `Text` | No | `null` | — | Giá trị sau thay đổi. |
| `ChangeReason` | `String(255)` | No | `null` | — | Lý do (cập nhật tay, gộp trùng, xác minh...). |
| `ChangedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm thay đổi. |

---

## 2. Source Domain

### 2.1. `PropertySource`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `Name` | `String(150)` | Yes | — | Non-empty | Tên nguồn hàng (cá nhân, môi giới, website...). |
| `SourceType` | `Enum` | Yes | `MANUAL` | `MANUAL`, `EXCEL_CSV`, `WEBSITE`, `API`, `BROKER` | Phân loại nguồn dữ liệu. |
| `TrustScore` | `Integer` | Yes | `3` | `1` đến `5` | Mức độ tin cậy của nguồn. |
| `IsActive` | `Boolean` | Yes | `true` | Boolean | Trạng thái còn sử dụng hay không. |
| `Notes` | `Text` | No | `""` | — | Ghi chú về nguồn. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Xóa mềm. |

### 2.2. `SourceRecord`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `SourceId` | `UUID` | Yes | — | FK → `PropertySource.Id` | Nguồn cung cấp bản ghi. |
| `PropertyId` | `UUID` | No | `null` | FK → `Property.Id` | BĐS đích sau khi tạo mới hoặc gộp. |
| `ExternalUrl` | `String(1000)` | No | `null` | Valid URL nếu có | Đường dẫn gốc (nếu thu thập từ web). |
| `RawPayload` | `JSON` | Yes | `{}` | Valid JSON | **Dữ liệu gốc nguyên bản** chưa chỉnh sửa. |
| `NormalizedPayload` | `JSON` | No | `null` | Valid JSON | **Dữ liệu đã chuẩn hóa** trước khi đưa vào `Property`. |
| `DuplicateScore` | `Decimal(5,2)` | No | `0` | `0` đến `100` | Điểm tin cậy trùng lặp tính toán được. |
| `DuplicateStatus` | `Enum` | Yes | `NEW` | `NEW`, `PENDING_REVIEW`, `AUTO_MERGED`, `MANUAL_MERGED`, `REJECTED` | Trạng thái xử lý trùng lặp. |
| `CollectedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm thu thập. |

### 2.3. `CrawlJob`, `CrawlResult` & `SourceChangeLog`
- **`CrawlJob`:** `Id` (UUID, Req), `SourceId` (UUID, FK), `JobType` (Enum: `EXCEL_IMPORT`, `URL_CRAWL`, `FILTER_CRAWL`, `PERIODIC_CHECK`), `Status` (Enum: `RUNNING`, `SUCCESS`, `PARTIAL`, `FAILED`), `TotalItems` (Int), `SuccessCount` (Int), `ErrorCount` (Int), `StartedAt` (DateTime), `FinishedAt` (DateTime).
- **`CrawlResult`:** `Id` (UUID, Req), `CrawlJobId` (UUID, FK), `SourceRecordId` (UUID, FK nullable), `TargetRef` (String — URL hoặc số dòng Excel), `Status` (Enum: `SUCCESS`, `DUPLICATE_PENDING`, `ERROR`), `ErrorMessage` (Text), `ProcessedAt` (DateTime).
- **`SourceChangeLog`:** `Id` (UUID, Req), `SourceRecordId` (UUID, FK), `ChangedField` (String), `OldValue` (Text), `NewValue` (Text), `IsAcknowledged` (Boolean, Default `false`), `DetectedAt` (DateTime).

---

## 3. Customer Domain & Shortlist Domain

### 3.1. `Customer`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `FullName` | `String(150)` | Yes | — | Min length 2 | Họ tên khách hàng. |
| `Phone` | `String(20)` | No | `null` | Định dạng SĐT VN | Số điện thoại liên hệ. |
| `Email` | `String(150)` | No | `null` | Valid email | Địa chỉ email (nếu có). |
| `LeadSource` | `String(100)` | No | `null` | — | Nguồn khách (Thủ công, Excel, Facebook, Zalo, Giới thiệu...). |
| `PipelineStage` | `Enum` | Yes | `NEW` | `NEW`, `CONTACTED`, `QUALIFIED`, `PROPERTY_SUGGESTED`, `VIEWING_SCHEDULED`, `NEGOTIATION`, `WON`, `LOST` | Giai đoạn chăm sóc khách hàng. |
| `Notes` | `Text` | No | `""` | — | Ghi chú chung về khách hàng. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Xóa mềm. |

### 3.2. `CustomerRequirement`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | Valid UUID | Khóa chính. |
| `CustomerId` | `UUID` | Yes | — | FK → `Customer.Id` | Khách hàng sở hữu nhu cầu. |
| `TransactionType` | `Enum` | Yes | `SALE` | `SALE`, `RENT` | Nhu cầu mua hay thuê. |
| `PropertyTypes` | `JSON` | No | `[]` | Array of strings | Danh sách loại hình BĐS mong muốn. |
| `TargetAreas` | `JSON` | No | `[]` | Array of strings | Danh sách khu vực (quận/huyện/phường) mong muốn. |
| `MinPriceVnd` | `Decimal(18,0)` | No | `null` | `>= 0` | Ngân sách tối thiểu (VND). |
| `MaxPriceVnd` | `Decimal(18,0)` | No | `null` | `>= MinPriceVnd` | Ngân sách tối đa (VND). |
| `MinAreaSqm` | `Decimal(10,2)` | No | `null` | `> 0` | Diện tích tối thiểu (m²). |
| `MaxAreaSqm` | `Decimal(10,2)` | No | `null` | `>= MinAreaSqm` | Diện tích tối đa (m²). |
| `SpecialNotes` | `Text` | No | `""` | — | Yêu cầu đặc biệt (hướng nhà, hẻm xe hơi...). |
| `IsActive` | `Boolean` | Yes | `true` | Boolean | Đánh dấu nhu cầu đang áp dụng cho Matching. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |

### 3.3. `PropertyRecommendation`, `CustomerInteraction`, `Shortlist` & `ShortlistItem`
- **`PropertyRecommendation`:** `Id` (UUID), `CustomerId` (UUID, FK), `PropertyId` (UUID, FK), `RecommendedAt` (DateTime), `FeedbackStatus` (Enum: `SENT`, `INTERESTED`, `VIEWED`, `REJECTED`), `FeedbackNote` (Text), `UpdatedAt` (DateTime).
- **`CustomerInteraction`:** `Id` (UUID), `CustomerId` (UUID, FK), `Channel` (Enum: `CALL`, `ZALO`, `FACEBOOK`, `MEETING`, `EMAIL`, `OTHER`), `InteractedAt` (DateTime), `Summary` (Text, Req), `Outcome` (Text), `CreatedAt` (DateTime).
- **`Shortlist`:** `Id` (UUID), `CustomerId` (UUID, FK nullable), `Name` (String, Req), `Description` (Text), `CreatedAt` (DateTime), `UpdatedAt` (DateTime), `DeletedAt` (DateTime).
- **`ShortlistItem`:** `Id` (UUID), `ShortlistId` (UUID, FK), `PropertyId` (UUID, FK), `SortOrder` (Int, Default `0`), `ComparisonNote` (Text), `AddedAt` (DateTime).

---

## 4. Supporting Domain

- **`UserAccount`:** `Id` (UUID), `Username` (String, Unique, Req), `PasswordHash` (String, Req), `LastLoginAt` (DateTime), `UpdatedAt` (DateTime).
- **`Notification`:** `Id` (UUID), `NotificationType` (Enum: `CRAWLER_CHANGE`, `DUPLICATE_PENDING`, `REMINDER_DUE`, `BACKUP_STATUS`), `Title` (String, Req), `Message` (Text), `ReferenceType` (String), `ReferenceId` (UUID), `IsRead` (Boolean, Default `false`), `CreatedAt` (DateTime).
- **`Reminder`:** `Id` (UUID), `CustomerId` (UUID, FK nullable), `PropertyId` (UUID, FK nullable), `Title` (String, Req), `DueAt` (DateTime, Req), `IsCompleted` (Boolean, Default `false`), `CreatedAt` (DateTime).
- **`BackupRecord`:** `Id` (UUID), `BackupType` (Enum: `AUTO`, `MANUAL`, `PRE_RESTORE`), `FilePath` (String, Req), `FileSizeBytes` (Integer), `Checksum` (String), `Status` (Enum: `IN_PROGRESS`, `COMPLETED`, `FAILED`), `CreatedAt` (DateTime).
- **`SystemSetting`:** `Key` (String, PK), `ValueJson` (JSON, Req), `UpdatedAt` (DateTime).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng Data Dictionary đầy đủ cho các thực thể MVP theo kiểu dữ liệu logic. |

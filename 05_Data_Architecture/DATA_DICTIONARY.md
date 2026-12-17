# DATA DICTIONARY — Từ điển dữ liệu (MVP Scope — Synchronized v2.0)

> **Phiên bản:** v2.1  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ 3 chiều với [DOMAIN_MODEL.md](./DOMAIN_MODEL.md) v2.1 và [ERD.md](./ERD.md) v2.1; lưu trữ bằng SQLite + Drizzle ORM cho metadata và thư mục cục bộ tách biệt cho file ảnh/tài liệu)

---

## 1. Property Domain

### 1.1. `PropertyTypeConfig` (`OQ-05`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Code` | `String(64)` | Yes | — | PK, uppercase snake_case | Mã loại hình BĐS (ví dụ: `TOWNHOUSE`, `APARTMENT`, `RESIDENTIAL_LAND`...). |
| `CategoryGroup` | `Enum` | Yes | — | `RESIDENTIAL`, `LAND`, `COMMERCIAL`, `INDUSTRIAL`, `OTHER` | Nhóm phân loại cấp 1. |
| `DisplayName` | `String(120)` | Yes | — | Non-empty | Tên hiển thị tiếng Việt (12 loại mặc định theo `OQ-05`, mở rộng được qua cấu hình). |
| `IsDefault` | `Boolean` | Yes | `false` | Boolean | Đánh dấu loại hình mặc định của hệ thống. |
| `IsActive` | `Boolean` | Yes | `true` | Boolean | Cho phép hiển thị trong dropdown tạo/lọc BĐS hay không. |
| `SortOrder` | `Integer` | Yes | `0` | `>= 0` | Thứ tự hiển thị. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |

### 1.2. `Property` (`OQ-05`, `OQ-09`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính duy nhất của BĐS. |
| `Code` | `String(32)` | Yes | Auto-generated | Unique | Mã quản lý nội bộ ngắn gọn (ví dụ: `BDS-0001`). |
| `Title` | `String(255)` | Yes | — | Min length 3 | Tiêu đề mô tả ngắn gọn BĐS. |
| `TransactionType` | `Enum` | Yes | `SALE` | `SALE`, `RENT` | Loại hình giao dịch (Bán / Cho thuê). |
| `PropertyTypeCode` | `String(64)` | Yes | — | FK → `PropertyTypeConfig.Code` | Loại hình BĐS tham chiếu danh mục cấu hình động. |
| `PriceVnd` | `Decimal(18,0)` | No | `null` | `>= 0` | Giá BĐS chuẩn hóa theo VND (validate theo ngữ cảnh `SALE` hoặc `RENT`; `null` nếu thỏa thuận). |
| `AreaSqm` | `Decimal(10,2)` | No | `null` | `> 0` | Diện tích chuẩn hóa theo m². |
| `AvailabilityStatus` | `Enum` | Yes | `NEWLY_COLLECTED` | `NEWLY_COLLECTED` (*Mới thu thập*), `FOR_SALE` (*Đang bán*), `FOR_RENT` (*Đang cho thuê*), `ON_HOLD` (*Tạm ngưng*), `TRANSACTED` (*Đã giao dịch*), `UNAVAILABLE` (*Không khả dụng*) | **Chiều trạng thái 1 (Độc lập):** Trạng thái khả dụng của BĐS; phải nhất quán với `TransactionType`. |
| `VerificationStatus` | `Enum` | Yes | `UNVERIFIED` | `UNVERIFIED` (*Chưa xác minh*), `IN_PROGRESS` (*Đang xác minh*), `VERIFIED` (*Đã xác minh*), `NEEDS_REVERIFICATION` (*Cần xác minh lại*) | **Chiều trạng thái 2 (Độc lập):** Trạng thái xác minh tổng thể của BĐS. |
| `Notes` | `Text` | No | `""` | — | Ghi chú tự do của người quản lý. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo hồ sơ. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật gần nhất. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Thời điểm xóa mềm (Soft Delete). |

### 1.3. `PropertyLocation`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id`, Unique | Liên kết 1:1 với BĐS. |
| `Province` | `String(100)` | No | `null` | — | Tỉnh / Thành phố chuẩn hóa. |
| `District` | `String(100)` | No | `null` | — | Quận / Huyện chuẩn hóa. |
| `Ward` | `String(100)` | No | `null` | — | Phường / Xã chuẩn hóa. |
| `Street` | `String(150)` | No | `null` | — | Tên đường. |
| `FullAddress` | `String(500)` | No | `null` | — | Địa chỉ đầy đủ hiển thị. |
| `Latitude` | `Decimal(9,6)` | No | `null` | `-90` đến `90` | Vĩ độ (nếu có). |
| `Longitude` | `Decimal(9,6)` | No | `null` | `-180` đến `180` | Kinh độ (nếu có). |

### 1.4. `PropertyFeature` (Custom Fields)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS sở hữu thuộc tính. |
| `FieldKey` | `String(64)` | Yes | — | Alphanumeric/snake_case | Mã định danh trường tùy chỉnh. |
| `FieldLabel` | `String(128)` | Yes | — | Non-empty | Tên hiển thị của trường. |
| `FieldValue` | `Text` | No | `null` | Theo `ValueType` | Giá trị lưu trữ. |
| `ValueType` | `Enum` | Yes | `TEXT` | `TEXT`, `NUMBER`, `BOOLEAN`, `DATE`, `SELECT` | Kiểu dữ liệu của trường tùy chỉnh. |

### 1.5. `PropertyMedia` (`OQ-02` — Metadata & Local File Reference, không lưu binary trong SQLite)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS sở hữu ảnh/tài liệu. |
| `MediaType` | `Enum` | Yes | `IMAGE` | `IMAGE`, `DOCUMENT` | Phân loại ảnh BĐS hay tài liệu PDF/cơ bản. |
| `Category` | `String(64)` | Yes | `GENERAL` | Non-empty | Nhóm phân loại ảnh/tài liệu (ví dụ: `EXTERIOR`, `INTERIOR`, `LEGAL_PDF`, `FLOOR_PLAN`, `OTHER`). |
| `FileName` | `String(255)` | Yes | — | Non-empty | Tên file gốc hiển thị cho người dùng. |
| `RelativeFilePath` | `String(500)` | Yes | — | Valid relative path | Đường dẫn tương đối tới file thực tế trong thư mục dữ liệu cục bộ (`./data/media/` hoặc `./data/documents/`). |
| `MimeType` | `String(100)` | Yes | — | Allowed image/PDF MIME | Kiểu MIME được kiểm tra hợp lệ khi upload. |
| `FileSizeBytes` | `Integer` | Yes | — | `> 0` | Dung lượng file tính theo byte. |
| `ChecksumSha256` | `String(64)` | Yes | — | 64-char hex | Mã băm SHA-256 phục vụ kiểm tra toàn vẹn khi Backup/Restore. |
| `IsPrimary` | `Boolean` | Yes | `false` | Boolean | Đánh dấu ảnh đại diện chính của BĐS. |
| `SortOrder` | `Integer` | Yes | `0` | `>= 0` | Thứ tự hiển thị. |
| `UploadedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tải lên. |

### 1.6. `PropertyVerification` (`OQ-09` — 6 nhóm xác minh chuẩn)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS được xác minh. |
| `VerificationGroup` | `Enum` | Yes | — | Unique cùng `PropertyId`; gồm 6 nhóm: `ADDRESS_LOCATION`, `PRICE`, `AREA_FEATURES`, `LEGAL_STATUS`, `IMAGES_CONDITION`, `OWNER_SOURCE` | Nhóm thông tin xác minh. |
| `Status` | `Enum` | Yes | `UNVERIFIED` | `UNVERIFIED`, `IN_PROGRESS`, `VERIFIED`, `NEEDS_REVERIFICATION` | Trạng thái xác minh của nhóm. |
| `Note` | `Text` | No | `""` | — | Ghi chú kiểm chứng. |
| `VerifiedAt` | `DateTime` | No | `null` | ISO 8601 | Thời điểm xác minh gần nhất. |

### 1.7. `PropertyHistory`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS có thay đổi. |
| `FieldName` | `String(64)` | Yes | — | Non-empty | Tên trường quan trọng bị thay đổi (ví dụ: `PriceVnd`, `AvailabilityStatus`, `VerificationStatus`, `MERGE`, `UNDO_MERGE`). |
| `OldValue` | `Text` | No | `null` | — | Giá trị trước thay đổi. |
| `NewValue` | `Text` | No | `null` | — | Giá trị sau thay đổi. |
| `ChangeReason` | `String(255)` | No | `null` | — | Lý do thay đổi. |
| `ChangedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm thay đổi (Append-only). |

---

## 2. Source Domain

### 2.1. `PropertySource`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `Name` | `String(150)` | Yes | — | Non-empty | Tên nguồn hàng (cá nhân, môi giới, website...). |
| `SourceType` | `Enum` | Yes | `MANUAL` | `MANUAL`, `EXCEL_CSV`, `WEBSITE`, `API`, `BROKER` | Phân loại nguồn dữ liệu. |
| `TrustScore` | `Integer` | Yes | `3` | `1` đến `5` | Mức độ tin cậy của nguồn. |
| `IsActive` | `Boolean` | Yes | `true` | Boolean | Trạng thái còn sử dụng / bật crawler hay không. |
| `Notes` | `Text` | No | `""` | — | Ghi chú về nguồn. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Xóa mềm. |

### 2.2. `SourceRecord` (`OQ-07`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `SourceId` | `UUID` | Yes | — | FK → `PropertySource.Id` | Nguồn cung cấp bản ghi. |
| `PropertyId` | `UUID` | No | `null` | FK → `Property.Id` | BĐS đích sau khi tạo mới hoặc gộp. |
| `ExternalUrl` | `String(1000)` | No | `null` | Valid URL nếu có | Đường dẫn gốc (nếu thu thập từ web). |
| `RawPayload` | `JSON` | Yes | `{}` | Valid JSON | **Dữ liệu gốc nguyên bản** chưa chỉnh sửa. |
| `NormalizedPayload` | `JSON` | No | `null` | Valid JSON | **Dữ liệu đã chuẩn hóa** trước khi đưa vào `Property`. |
| `DuplicateConfidence` | `Enum` | No | `LOW` | `HIGH`, `MEDIUM`, `LOW` | Mức độ tin cậy trùng lặp (`TQ-01` sẽ định nghĩa công thức phân loại trước khi code). |
| `DuplicateStatus` | `Enum` | Yes | `NEW` | `NEW`, `PENDING_REVIEW`, `AUTO_MERGED`, `MANUAL_MERGED`, `UNMERGED`, `REJECTED` | Trạng thái xử lý trùng lặp (hỗ trợ Undo Merge). |
| `CollectedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm thu thập. |

### 2.3. `CrawlJob`, `CrawlResult` & `SourceChangeLog` (`OQ-08`)
- **`CrawlJob`:** `Id` (UUID, PK), `SourceId` (UUID, FK), `JobType` (Enum: `EXCEL_IMPORT`, `URL_CRAWL`, `LISTING_CRAWL`, `PERIODIC_CHECK`), `Status` (Enum: `QUEUED`, `RUNNING`, `PAUSED`, `CANCELLED`, `SUCCESS`, `PARTIAL`, `FAILED`), `TotalItems` (Int), `SuccessCount` (Int), `ErrorCount` (Int), `StartedAt` (DateTime), `FinishedAt` (DateTime).
- **`CrawlResult`:** `Id` (UUID, PK), `CrawlJobId` (UUID, FK), `SourceRecordId` (UUID, FK nullable), `TargetRef` (String — URL hoặc số dòng Excel), `Status` (Enum: `SUCCESS`, `DUPLICATE_PENDING`, `ERROR`), `ErrorMessage` (Text), `ProcessedAt` (DateTime).
- **`SourceChangeLog`:** `Id` (UUID, PK), `SourceRecordId` (UUID, FK), `ChangedField` (String), `OldValue` (Text), `NewValue` (Text), `IsAcknowledged` (Boolean, Default `false`), `DetectedAt` (DateTime).

---

## 3. Customer Domain & Shortlist Domain (`OQ-01`)

### 3.1. `Customer`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `FullName` | `String(150)` | Yes | — | Min length 2 | Họ tên khách hàng. |
| `Phone` | `String(20)` | No | `null` | Định dạng SĐT VN | Số điện thoại liên hệ. |
| `Email` | `String(150)` | No | `null` | Valid email | Địa chỉ email (nếu có). |
| `LeadSource` | `String(100)` | No | `null` | — | Nguồn khách chọn từ dropdown/tag thủ công. |
| `PipelineStage` | `Enum` | Yes | `NEW` | `NEW`, `CONTACTED`, `QUALIFIED`, `PROPERTY_SUGGESTED`, `VIEWING_SCHEDULED`, `NEGOTIATION`, `WON`, `LOST` | Giai đoạn chăm sóc khách hàng (7 bước, cập nhật thủ công). |
| `Notes` | `Text` | No | `""` | — | Ghi chú chung về khách hàng. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |
| `DeletedAt` | `DateTime` | No | `null` | ISO 8601 | Xóa mềm. |

### 3.2. `CustomerRequirement`
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `CustomerId` | `UUID` | Yes | — | FK → `Customer.Id` | Khách hàng sở hữu nhu cầu. |
| `TransactionType` | `Enum` | Yes | `SALE` | `SALE`, `RENT` | Nhu cầu mua hay thuê. |
| `PropertyTypeCodes` | `JSON` | No | `[]` | Array of `PropertyTypeConfig.Code` | Danh sách loại hình BĐS mong muốn. |
| `TargetAreas` | `JSON` | No | `[]` | Array of strings | Danh sách khu vực mong muốn. |
| `MinPriceVnd` | `Decimal(18,0)` | No | `null` | `>= 0` | Ngân sách tối thiểu (VND). |
| `MaxPriceVnd` | `Decimal(18,0)` | No | `null` | `>= MinPriceVnd` | Ngân sách tối đa (VND). |
| `MinAreaSqm` | `Decimal(10,2)` | No | `null` | `> 0` | Diện tích tối thiểu (m²). |
| `MaxAreaSqm` | `Decimal(10,2)` | No | `null` | `>= MinAreaSqm` | Diện tích tối đa (m²). |
| `SpecialNotes` | `Text` | No | `""` | — | Yêu cầu đặc biệt (hướng nhà, hẻm xe hơi...). |
| `IsActive` | `Boolean` | Yes | `true` | Boolean | Đánh dấu nhu cầu đang áp dụng cho Matching. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |

### 3.3. `ViewingAppointment` (`OQ-01`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `CustomerId` | `UUID` | Yes | — | FK → `Customer.Id` | Khách hàng đi xem BĐS. |
| `PropertyId` | `UUID` | Yes | — | FK → `Property.Id` | BĐS được hẹn xem. |
| `ScheduledAt` | `DateTime` | Yes | — | ISO 8601 | Thời gian hẹn xem nhà. |
| `Location` | `String(255)` | No | `null` | — | Địa điểm gặp mặt. |
| `Status` | `Enum` | Yes | `SCHEDULED` | `SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW` | Trạng thái lịch hẹn. |
| `OutcomeNote` | `Text` | No | `""` | — | Ghi chú sau buổi xem nhà. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |

### 3.4. `Task` (`OQ-01`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `CustomerId` | `UUID` | No | `null` | FK → `Customer.Id` | Khách hàng liên quan (tùy chọn). |
| `PropertyId` | `UUID` | No | `null` | FK → `Property.Id` | BĐS liên quan (tùy chọn). |
| `Title` | `String(200)` | Yes | — | Non-empty | Tiêu đề công việc cần làm. |
| `Description` | `Text` | No | `""` | — | Mô tả chi tiết công việc. |
| `DueAt` | `DateTime` | No | `null` | ISO 8601 | Hạn hoàn thành. |
| `Status` | `Enum` | Yes | `TODO` | `TODO`, `IN_PROGRESS`, `DONE`, `CANCELLED` | Trạng thái công việc. |
| `CompletedAt` | `DateTime` | No | `null` | ISO 8601 | Thời điểm hoàn thành. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |
| `UpdatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm cập nhật. |

### 3.5. `PropertyRecommendation`, `CustomerInteraction`, `Shortlist` & `ShortlistItem`
- **`PropertyRecommendation`:** `Id` (UUID, PK), `CustomerId` (UUID, FK), `PropertyId` (UUID, FK), `RecommendedAt` (DateTime), `FeedbackStatus` (Enum: `SENT`, `INTERESTED`, `VIEWED`, `REJECTED`), `FeedbackNote` (Text), `UpdatedAt` (DateTime).
- **`CustomerInteraction`:** `Id` (UUID, PK), `CustomerId` (UUID, FK), `Channel` (Enum: `CALL`, `ZALO`, `FACEBOOK`, `MEETING`, `EMAIL`, `OTHER`), `InteractedAt` (DateTime), `Summary` (Text, Req), `Outcome` (Text), `CreatedAt` (DateTime).
- **`Shortlist`:** `Id` (UUID, PK), `CustomerId` (UUID, FK nullable), `Name` (String, Req), `Description` (Text), `CreatedAt` (DateTime), `UpdatedAt` (DateTime), `DeletedAt` (DateTime).
- **`ShortlistItem`:** `Id` (UUID, PK), `ShortlistId` (UUID, FK), `PropertyId` (UUID, FK), `SortOrder` (Int, Default `0`), `ComparisonNote` (Text), `AddedAt` (DateTime).

---

## 4. Supporting Domain

### 4.1. `Reminder` (`OQ-01`)
| Field Name | Data Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `Id` | `UUID` | Yes | Auto-generated | PK, Valid UUID | Khóa chính. |
| `TaskId` | `UUID` | No | `null` | FK → `Task.Id` | Liên kết tùy chọn tới công việc (`Task`). |
| `CustomerId` | `UUID` | No | `null` | FK → `Customer.Id` | Liên kết tùy chọn tới khách hàng. |
| `PropertyId` | `UUID` | No | `null` | FK → `Property.Id` | Liên kết tùy chọn tới BĐS. |
| `Title` | `String(200)` | Yes | — | Non-empty | Nội dung nhắc việc. |
| `DueAt` | `DateTime` | Yes | — | ISO 8601 | Thời điểm đến hạn nhắc. |
| `IsCompleted` | `Boolean` | Yes | `false` | Boolean | Đã xử lý hay chưa. |
| `CreatedAt` | `DateTime` | Yes | Current UTC | ISO 8601 | Thời điểm tạo. |

### 4.2. `UserAccount`, `Notification`, `BackupRecord` & `SystemSetting`
- **`UserAccount`:** `Id` (UUID, PK), `Username` (String, Unique, Req), `PasswordHash` (String, Req — Argon2id/bcrypt), `LastLoginAt` (DateTime), `UpdatedAt` (DateTime).
- **`Notification`:** `Id` (UUID, PK), `NotificationType` (Enum: `CRAWLER_CHANGE`, `DUPLICATE_PENDING`, `REMINDER_DUE`, `BACKUP_STATUS`), `Title` (String, Req), `Message` (Text), `ReferenceType` (String — *polymorphic logical reference, không phải FK vật lý*), `ReferenceId` (UUID — *trỏ tới `Reminder`/`SourceChangeLog`/`SourceRecord`/`BackupRecord` tùy `ReferenceType`*), `IsRead` (Boolean, Default `false`), `CreatedAt` (DateTime).
- **`BackupRecord`:** `Id` (UUID, PK), `BackupType` (Enum: `AUTO_DAILY`, `MANUAL`, `PRE_RESTORE`), `BackupDirPath` (String, Req), `ManifestFilePath` (String, Req), `TotalSizeBytes` (Integer), `ManifestChecksumSha256` (String, Req), `Status` (Enum: `IN_PROGRESS`, `COMPLETED`, `FAILED`), `CreatedAt` (DateTime).
- **`SystemSetting`:** `Key` (String, PK), `ValueJson` (JSON, Req), `UpdatedAt` (DateTime).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.1 | 2026-12-17 | Làm rõ `Notification.(ReferenceType, ReferenceId)` là tham chiếu đa hình (không phải FK vật lý) và cập nhật tham chiếu đồng bộ `DOMAIN_MODEL.md` v2.1 & `ERD.md` v2.1. |
| v2.0 | 2026-12-17 | Đồng bộ hoàn toàn với `DOMAIN_MODEL.md` v2.0 và `ERD.md` v2.0: xóa `Property.Status`/`OverallVerificationStatus`, thêm bảng đầy đủ cho `PropertyTypeConfig`, `PropertyMedia`, `ViewingAppointment`, `Task`, `Reminder` và cập nhật 6 nhóm `PropertyVerification`. |
| v1.0 | 2026-12-17 | Bản từ điển dữ liệu ban đầu. |

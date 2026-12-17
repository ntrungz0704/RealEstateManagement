# ERD — Sơ đồ thực thể quan hệ (Entity Relationship Diagram)

> **Phiên bản:** v2.1  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ 3 chiều với [DOMAIN_MODEL.md](./DOMAIN_MODEL.md) v2.1 và [DATA_DICTIONARY.md](./DATA_DICTIONARY.md) v2.1 — đã sửa cardinality `PROPERTY |o--o{ SOURCE_RECORD` và tách `NOTIFICATION` thành tham chiếu đa hình không phải FK trực tiếp)

---

## 1. ERD — Miền BĐS & Nguồn hàng (Property & Source Domain)

```mermaid
erDiagram
    PROPERTY_TYPE_CONFIG ||--o{ PROPERTY : "phan loai"
    PROPERTY_SOURCE ||--o{ SOURCE_RECORD : "cung cap"
    PROPERTY_SOURCE ||--o{ CRAWL_JOB : "chay thu thap"
    CRAWL_JOB ||--o{ CRAWL_RESULT : "ghi nhan"
    CRAWL_RESULT |o--o| SOURCE_RECORD : "tao ra"
    SOURCE_RECORD ||--o{ SOURCE_CHANGE_LOG : "phat hien bien dong"
    PROPERTY |o--o{ SOURCE_RECORD : "lien ket (0..1:N)"

    PROPERTY ||--|| PROPERTY_LOCATION : "co vi tri"
    PROPERTY ||--o{ PROPERTY_FEATURE : "co custom fields"
    PROPERTY ||--o{ PROPERTY_MEDIA : "co anh va tai lieu"
    PROPERTY ||--o{ PROPERTY_VERIFICATION : "xac minh 6 nhom"
    PROPERTY ||--o{ PROPERTY_HISTORY : "luu lich su"

    PROPERTY_TYPE_CONFIG {
        string Code PK
        string CategoryGroup
        string DisplayName
        boolean IsDefault
        boolean IsActive
        int SortOrder
        datetime CreatedAt
    }

    PROPERTY {
        uuid Id PK
        string Code UK
        string Title
        enum TransactionType
        string PropertyTypeCode FK
        decimal PriceVnd
        decimal AreaSqm
        enum AvailabilityStatus
        enum VerificationStatus
        text Notes
        datetime CreatedAt
        datetime UpdatedAt
        datetime DeletedAt
    }

    PROPERTY_LOCATION {
        uuid Id PK
        uuid PropertyId FK
        string Province
        string District
        string Ward
        string Street
        string FullAddress
        decimal Latitude
        decimal Longitude
    }

    PROPERTY_FEATURE {
        uuid Id PK
        uuid PropertyId FK
        string FieldKey
        string FieldLabel
        string FieldValue
        enum ValueType
    }

    PROPERTY_MEDIA {
        uuid Id PK
        uuid PropertyId FK
        enum MediaType
        string Category
        string FileName
        string RelativeFilePath
        string MimeType
        int FileSizeBytes
        string ChecksumSha256
        boolean IsPrimary
        int SortOrder
        datetime UploadedAt
    }

    PROPERTY_VERIFICATION {
        uuid Id PK
        uuid PropertyId FK
        enum VerificationGroup
        enum Status
        text Note
        datetime VerifiedAt
    }

    PROPERTY_HISTORY {
        uuid Id PK
        uuid PropertyId FK
        string FieldName
        text OldValue
        text NewValue
        string ChangeReason
        datetime ChangedAt
    }

    PROPERTY_SOURCE {
        uuid Id PK
        string Name
        enum SourceType
        int TrustScore
        boolean IsActive
        text Notes
        datetime CreatedAt
        datetime UpdatedAt
        datetime DeletedAt
    }

    SOURCE_RECORD {
        uuid Id PK
        uuid SourceId FK
        uuid PropertyId FK
        string ExternalUrl
        json RawPayload
        json NormalizedPayload
        enum DuplicateConfidence
        enum DuplicateStatus
        datetime CollectedAt
    }

    CRAWL_JOB {
        uuid Id PK
        uuid SourceId FK
        enum JobType
        enum Status
        int TotalItems
        int SuccessCount
        int ErrorCount
        datetime StartedAt
        datetime FinishedAt
    }

    CRAWL_RESULT {
        uuid Id PK
        uuid CrawlJobId FK
        uuid SourceRecordId FK
        string TargetRef
        enum Status
        text ErrorMessage
        datetime ProcessedAt
    }

    SOURCE_CHANGE_LOG {
        uuid Id PK
        uuid SourceRecordId FK
        string ChangedField
        text OldValue
        text NewValue
        boolean IsAcknowledged
        datetime DetectedAt
    }
```

---

## 2. ERD — Miền Khách hàng, Shortlist & Hỗ trợ (Customer, Shortlist & Supporting Domain)

```mermaid
erDiagram
    CUSTOMER ||--o{ CUSTOMER_REQUIREMENT : "co nhu cau"
    CUSTOMER ||--o{ CUSTOMER_INTERACTION : "co tuong tac"
    CUSTOMER ||--o{ CUSTOMER_PROPERTY : "quan tam"
    PROPERTY ||--o{ CUSTOMER_PROPERTY : "duoc quan tam"
    CUSTOMER ||--o{ PROPERTY_RECOMMENDATION : "duoc gioi thieu"
    PROPERTY ||--o{ PROPERTY_RECOMMENDATION : "gioi thieu cho"
    CUSTOMER ||--o{ VIEWING_APPOINTMENT : "dat lich xem"
    PROPERTY ||--o{ VIEWING_APPOINTMENT : "duoc xem"

    CUSTOMER |o--o{ SHORTLIST : "gan voi"
    SHORTLIST ||--o{ SHORTLIST_ITEM : "chua"
    PROPERTY ||--o{ SHORTLIST_ITEM : "nam trong"
    PROPERTY ||--o| FAVORITE : "duoc yeu thich"

    CUSTOMER |o--o{ TASK : "gan cong viec"
    PROPERTY |o--o{ TASK : "gan cong viec"
    TASK |o--o{ REMINDER : "co nhac viec"
    CUSTOMER |o--o{ REMINDER : "nhac viec"
    PROPERTY |o--o{ REMINDER : "nhac viec"

    CUSTOMER {
        uuid Id PK
        string FullName
        string Phone
        string Email
        string LeadSource
        enum PipelineStage
        text Notes
        datetime CreatedAt
        datetime UpdatedAt
        datetime DeletedAt
    }

    CUSTOMER_REQUIREMENT {
        uuid Id PK
        uuid CustomerId FK
        enum TransactionType
        json PropertyTypeCodes
        json TargetAreas
        decimal MinPriceVnd
        decimal MaxPriceVnd
        decimal MinAreaSqm
        decimal MaxAreaSqm
        text SpecialNotes
        boolean IsActive
        datetime UpdatedAt
    }

    CUSTOMER_INTERACTION {
        uuid Id PK
        uuid CustomerId FK
        enum Channel
        datetime InteractedAt
        text Summary
        text Outcome
        datetime CreatedAt
    }

    CUSTOMER_PROPERTY {
        uuid Id PK
        uuid CustomerId FK
        uuid PropertyId FK
        enum InterestLevel
        text Note
        datetime UpdatedAt
    }

    PROPERTY_RECOMMENDATION {
        uuid Id PK
        uuid CustomerId FK
        uuid PropertyId FK
        datetime RecommendedAt
        enum FeedbackStatus
        text FeedbackNote
        datetime UpdatedAt
    }

    VIEWING_APPOINTMENT {
        uuid Id PK
        uuid CustomerId FK
        uuid PropertyId FK
        datetime ScheduledAt
        string Location
        enum Status
        text OutcomeNote
        datetime CreatedAt
        datetime UpdatedAt
    }

    TASK {
        uuid Id PK
        uuid CustomerId FK
        uuid PropertyId FK
        string Title
        text Description
        datetime DueAt
        enum Status
        datetime CompletedAt
        datetime CreatedAt
        datetime UpdatedAt
    }

    SHORTLIST {
        uuid Id PK
        uuid CustomerId FK
        string Name
        text Description
        datetime CreatedAt
        datetime UpdatedAt
        datetime DeletedAt
    }

    SHORTLIST_ITEM {
        uuid Id PK
        uuid ShortlistId FK
        uuid PropertyId FK
        int SortOrder
        text ComparisonNote
        datetime AddedAt
    }

    FAVORITE {
        uuid Id PK
        uuid PropertyId FK
        datetime CreatedAt
    }

    REMINDER {
        uuid Id PK
        uuid TaskId FK
        uuid CustomerId FK
        uuid PropertyId FK
        string Title
        datetime DueAt
        boolean IsCompleted
        datetime CreatedAt
    }
```

---

## 3. Các thực thể Hệ thống độc lập & Tham chiếu đa hình (Standalone & Polymorphic Entities)

- `USER_ACCOUNT` (`Id` PK, `Username` UK, `PasswordHash`, `LastLoginAt`, `UpdatedAt`)
- `SYSTEM_SETTING` (`Key` PK, `ValueJson`, `UpdatedAt`)
- `BACKUP_RECORD` (`Id` PK, `BackupType`, `BackupDirPath`, `ManifestFilePath`, `TotalSizeBytes`, `ManifestChecksumSha256`, `Status`, `CreatedAt`)
- `NOTIFICATION` (`Id` PK, `NotificationType`, `Title`, `Message`, `ReferenceType`, `ReferenceId`, `IsRead`, `CreatedAt`) — *Sử dụng cặp `(ReferenceType, ReferenceId)` làm **tham chiếu logic đa hình (polymorphic reference)** tới `Reminder`, `SourceChangeLog`, `SourceRecord` hoặc `BackupRecord`; **không** dùng khóa ngoại (FK) quan hệ trực tiếp.*

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.1 | 2026-12-17 | Sửa cardinality `PROPERTY |o--o{ SOURCE_RECORD` phản ánh `SourceRecord.PropertyId` nullable; bỏ quan hệ FK sai `REMINDER |o--o{ NOTIFICATION` và chuyển `NOTIFICATION` sang nhóm tham chiếu đa hình; cập nhật tham chiếu header tới `DOMAIN_MODEL.md` v2.1 & `DATA_DICTIONARY.md` v2.1. |
| v2.0 | 2026-12-17 | Đồng bộ hoàn toàn ERD với `DOMAIN_MODEL.md` v2.0: thay `Status`/`OverallVerificationStatus` bằng `AvailabilityStatus` (6 trạng thái) & `VerificationStatus` (4 trạng thái); bổ sung đầy đủ thực thể và quan hệ cho `PROPERTY_TYPE_CONFIG`, `PROPERTY_MEDIA`, `VIEWING_APPOINTMENT`, `TASK`. |
| v1.0 | 2026-12-17 | Thiết kế sơ đồ ERD ban đầu bằng Mermaid. |

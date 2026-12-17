# ERD — Sơ đồ thực thể quan hệ (Entity Relationship Diagram)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Mô hình khái niệm/logic, chưa gắn với hệ quản trị CSDL cụ thể; đồng bộ với [DOMAIN_MODEL.md](file:///e:/RealEstateManagement/05_Data_Architecture/DOMAIN_MODEL.md) v1.0)

---

## 1. ERD — Miền BĐS & Nguồn hàng (Property & Source Domain)

```mermaid
erDiagram
    PROPERTY_SOURCE ||--o{ SOURCE_RECORD : "cung cap"
    PROPERTY_SOURCE ||--o{ CRAWL_JOB : "chay thu thap"
    CRAWL_JOB ||--o{ CRAWL_RESULT : "ghi nhan"
    CRAWL_RESULT |o--o| SOURCE_RECORD : "tao ra"
    SOURCE_RECORD ||--o{ SOURCE_CHANGE_LOG : "phat hien bien dong"
    PROPERTY ||--o{ SOURCE_RECORD : "lien ket (1:N)"

    PROPERTY ||--|| PROPERTY_LOCATION : "co vi tri"
    PROPERTY ||--o{ PROPERTY_FEATURE : "co custom fields"
    PROPERTY ||--o{ PROPERTY_MEDIA : "co anh/media"
    PROPERTY ||--o{ PROPERTY_VERIFICATION : "xac minh theo nhom"
    PROPERTY ||--o{ PROPERTY_HISTORY : "luu lich su"

    PROPERTY {
        uuid Id PK
        string Code UK
        string Title
        enum TransactionType
        string PropertyType
        decimal PriceVnd
        decimal AreaSqm
        enum Status
        enum OverallVerificationStatus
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

    PROPERTY_VERIFICATION {
        uuid Id PK
        uuid PropertyId FK
        string VerificationGroup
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
        decimal DuplicateScore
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

    CUSTOMER |o--o{ REMINDER : "nhac viec"
    PROPERTY |o--o{ REMINDER : "nhac viec"
    REMINDER |o--o{ NOTIFICATION : "tao thong bao"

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
        string PropertyTypes
        string TargetAreas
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
        enum Status
        text Note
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
        uuid CustomerId FK
        uuid PropertyId FK
        string Title
        datetime DueAt
        boolean IsCompleted
        datetime CreatedAt
    }

    NOTIFICATION {
        uuid Id PK
        enum NotificationType
        string Title
        text Message
        string ReferenceType
        uuid ReferenceId
        boolean IsRead
        datetime CreatedAt
    }
```

---

## 3. Các thực thể Hệ thống độc lập (Standalone Supporting Entities)

- `USER_ACCOUNT` (`Id`, `Username`, `PasswordHash`, `LastLoginAt`, `UpdatedAt`)
- `SYSTEM_SETTING` (`Key` PK, `ValueJson`, `UpdatedAt`)
- `BACKUP_RECORD` (`Id` PK, `BackupType`, `FilePath`, `FileSizeBytes`, `Checksum`, `Status`, `CreatedAt`)

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Thiết kế sơ đồ ERD bằng Mermaid cho toàn bộ các thực thể MVP. |

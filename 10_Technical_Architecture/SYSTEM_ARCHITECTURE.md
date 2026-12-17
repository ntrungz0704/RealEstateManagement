# SYSTEM ARCHITECTURE — Kiến trúc hệ thống & Thiết kế kỹ thuật

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Approved Architecture (Đồng bộ với Approved Tech Stack: Fastify + SQLite WAL/FTS5 + Drizzle ORM + Local File Storage)

---

## 1. Kiến trúc tổng thể (Modular Monolith — Local-first)

Để tối ưu cho mô hình **Local-first, Single-user, Free-first** nhưng vẫn đảm bảo **Modular Architecture** (dễ mở rộng Marketing, Transaction, Documents), hệ thống áp dụng kiến trúc **Modular Monolith** chạy cục bộ trên máy tính cá nhân.

```mermaid
flowchart TB
    Browser["Desktop Browser (React SPA)"] <-->|"HTTP REST (127.0.0.1)"| API["Local Backend Server (Fastify)"]

    subgraph CoreModules["Modular Domain Services"]
        M_AUTH["Auth & Settings Module"]
        M_PROP["Property & Search Module"]
        M_SRC["Source & Collection Module"]
        M_CRM["Customer CRM, Matching & Rec Module"]
        M_OPS["Dashboard, Notification & Backup Module"]
    end

    API --> CoreModules
    M_SRC --> Worker["Crawler & Import Worker (Isolated)"]
    Worker -->|"HTTP/Playwright"| Web["Website Công Khai Khả Thi"]

    CoreModules --> DB[("Local Database (SQLite WAL + FTS5)")]
    M_OPS --> FS["Local File & Backup Storage"]
```

---

## 2. Cấu trúc ứng dụng & Ranh giới Module (Application Structure & Module Boundaries)

```text
app/
├── frontend/                   # React + TypeScript SPA
│   ├── src/
│   │   ├── components/         # 19 Design System components (theo COMPONENT_SPEC.md)
│   │   ├── modules/            # Tách theo nghiệp vụ: property, source, collection, crm, shortlist, dashboard, settings
│   │   └── shared/             # API client, formatters (VND, DD/MM/YYYY), i18n
└── backend/                    # Node.js + Fastify API Server
    ├── src/
    │   ├── core/               # Database, Auth, Logger, Error Handler, Scheduler
    │   ├── modules/            # Mỗi module độc lập gồm: routes, service, repository, schema
    │   │   ├── auth/
    │   │   ├── property/
    │   │   ├── source/
    │   │   ├── collection/     # Import, Crawler plugins, Duplicate Detection
    │   │   ├── crm/            # Customer, Requirement, Matching, Recommendation, Interaction
    │   │   ├── shortlist/
    │   │   ├── notification/
    │   │   └── backup/
    │   └── future/             # Ranh giới mở rộng sau này: marketing/, transaction/, document/
    └── data/                   # Thư mục dữ liệu cục bộ (db.sqlite, uploads/, backups/, logs/)
```

**Quy tắc ranh giới Module:**
- Mỗi module chỉ giao tiếp với module khác thông qua **Service Interface** công khai, không truy vấn chéo trực tiếp vào bảng nội bộ của module khác khi không cần thiết.
- **Crawler Worker** chạy tách biệt (async job + timeout + catch toàn bộ lỗi) để lỗi mạng/HTML tuyệt đối không làm treo API Server (`NFR-REL-01`).

---

## 3. Database Strategy, API Design & Operational Design

### 3.1. Database Strategy
- Sử dụng **SQLite** ở chế độ **WAL (Write-Ahead Logging)** để đọc/ghi đồng thời mượt mà và giảm rủi ro hỏng file khi mất điện đột ngột.
- Bật `PRAGMA foreign_keys = ON` để cưỡng chế toàn vẹn khóa ngoại.
- Sử dụng **FTS5** (Full-Text Search) hỗ trợ tìm kiếm tiếng Việt nhanh trên `Property` và `Customer`.
- Mọi thay đổi schema đều quản lý qua **Migration scripts** có phiên bản.

### 3.2. API Design
- Chuẩn **RESTful JSON API** với tiền tố `/api/v1/<module>`.
- Định dạng phản hồi thống nhất:
  - Thành công: `{ "data": ..., "meta": { "page": 1, "pageSize": 20, "total": 142 } }`
  - Lỗi: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`
- Hỗ trợ lọc, sắp xếp và phân trang chuẩn hóa qua query params (`?page=1&pageSize=20&sort=updatedAt:desc`).

### 3.3. File Storage & Backup Strategy
- **File Storage (`OQ-02`):** Lưu ảnh BĐS và tài liệu PDF/cơ bản trong **thư mục dữ liệu cục bộ tách biệt** (`./data/media/`, `./data/documents/`), chỉ lưu metadata và đường dẫn tham chiếu trong SQLite (không lưu file nhị phân trực tiếp trong SQLite). Tách riêng `db/`, `backups/`, `temp_imports/`, `logs/`.
- **Backup Strategy (`OQ-10`):**
  - Hỗ trợ **Backup tự động hàng ngày** và **Backup thủ công ngay**, lưu vào thư mục cục bộ do người dùng chọn, có **chính sách lưu giữ (Retention Policy)** và **tự động dọn dẹp bản sao lưu quá hạn**.
  - Dùng cơ chế sao lưu an toàn của SQLite (online backup API / `VACUUM INTO`), tính **SHA-256 Checksum**, lưu bản ghi vào `BackupRecord`; kiểm tra toàn vẹn & tạo `PRE_RESTORE` snapshot trước khi khôi phục. *(Google Drive nằm ngoài MVP)*.

### 3.4. Logging, Error Handling & Configuration
- **Logging:** Structured JSON logs (xoay vòng file log theo ngày, giới hạn dung lượng) — **không bao giờ** ghi mật khẩu, session token hay dữ liệu nhạy cảm vào log.
- **Error Handling:** Global Error Handler phân loại rõ lỗi nghiệp vụ (`400/404/409`), lỗi xác thực (`401`) và lỗi hệ thống (`500`) kèm thông báo tiếng Việt dễ hiểu cho người dùng.
- **Configuration:** Cấu hình hạ tầng qua file `.env` cục bộ (port, đường dẫn thư mục data); cấu hình nghiệp vụ (lịch backup, Custom Fields, ngôn ngữ) lưu trong bảng `SystemSetting`.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Thiết kế kiến trúc Modular Monolith Local-first, cấu trúc thư mục, Database, API và Backup Strategy. |

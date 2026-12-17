# IMPLEMENTATION WAVE 1 — READINESS REVIEW & EXECUTION PLAN
## Real Estate CRM & Property Source Management (`PBI-001` → `PBI-006`)

> **Phiên bản:** v1.0  
> **Ngày lập báo cáo:** 2026-12-17  
> **Branch tài liệu nền:** `review/real-estate-product-documentation` (`42d7e0da7552d632b7b53b9304815b96a1bd9ab9`)  
> **Branch review hiện tại:** `review/implementation-wave-1-readiness`  
> **Trạng thái:** `READY WITH LIMITATIONS` — Chờ Project Owner phê duyệt trước khi bắt đầu viết code.

---

## 1. Executive Summary

Đợt rà soát đánh giá mức độ sẵn sàng triển khai **Implementation Wave 1 (`PBI-001` đến `PBI-006`)** dựa trên toàn bộ bộ tài liệu đã được Project Owner phê duyệt (`PRD.md` v2.0, `BUSINESS_RULES.md` v2.0, `DOMAIN_MODEL.md` / `ERD.md` / `DATA_DICTIONARY.md` v2.1, `TECH_STACK.md` / `SYSTEM_ARCHITECTURE.md` / `SECURITY.md` v2.0, `PRODUCT_BACKLOG.md` v2.0, `ACCEPTANCE_CRITERIA.md` v2.1).

- **Kết luận tổng thể:** **`READY WITH LIMITATIONS`**.
- **Lý do sẵn sàng:** Kiến trúc Modular Monolith Local-first, Approved Tech Stack (React/Fastify/SQLite WAL+FTS5/Drizzle ORM), mô hình dữ liệu 3 chiều v2.1 và đặc tả chức năng lõi của Wave 1 đã đồng bộ hoàn toàn. Hai câu hỏi kỹ thuật còn mở (`TQ-01` Duplicate Detection thresholds và `TQ-02` Crawler adapters/ToS) thuộc **Wave 2 (`PBI-010`, `PBI-011`)** và **không chặn Wave 1**.
- **Giới hạn đã xác định (Limitations):**
  1. `AC-002` (App Shell) và `AC-003` (Source Profile) được tham chiếu trong `PRODUCT_BACKLOG.md` nhưng chưa có khối `Given / When / Then` riêng trong `ACCEPTANCE_CRITERIA.md`.
  2. `PBI-001` (Auth) chưa có mục đặc tả chi tiết ở `06_Functional_Specification/` (mới có ở `PRD.md` & `SECURITY.md`); cần chốt thời lượng session timeout và giới hạn dung lượng file upload cho `PropertyMedia` (`PBI-004`).

---

## 2. PBI-001 to PBI-006 Verification

Nguồn đối chiếu chính thức: [09_MVP_Planning/PRODUCT_BACKLOG.md](./09_MVP_Planning/PRODUCT_BACKLOG.md) (Mục 2) và [09_MVP_Planning/IMPLEMENTATION_ROADMAP.md](./09_MVP_Planning/IMPLEMENTATION_ROADMAP.md) (Wave 1).

| PBI | Feature | Business Objective & User Story | Priority / Complexity | Dependencies | AC Ref | Tài liệu liên quan |
|---|---|---|---|---|---|---|
| **PBI-001** | **Single-user Auth** | Bảo vệ ứng dụng nội bộ bằng 1 tài khoản `username/password` cục bộ (`AUTH-001/002`, `SET-003`), băm mật khẩu an toàn. *User Story:* Là người quản lý BĐS, tôi muốn thiết lập mật khẩu lần đầu và đăng nhập để bảo vệ dữ liệu trên máy cá nhân. | `P0` / `M` | — | `AC-001` | `PRD.md` (`FR-AUTH-01`), `SECURITY.md` (Mục 1.2), `DATA_DICTIONARY.md` (`UserAccount`) |
| **PBI-002** | **App Shell & Navigation** | Dựng khung Workspace Desktop-first (Sidebar 7 mục MVP, Topbar, Breadcrumb, Global Search `Ctrl+K`, Quick Actions). *User Story:* Là người quản lý BĐS, tôi muốn điều hướng nhanh giữa các module MVP và tìm kiếm toàn cục bằng phím tắt. | `P0` / `M` | `PBI-001` | `AC-002` *(thiếu khối G/W/T)* | `SITEMAP.md`, `NAVIGATION.md`, `UX_SPECIFICATION.md`, `COMPONENT_SPEC.md` |
| **PBI-003** | **Source Profile CRUD** | Quản lý hồ sơ nguồn hàng (`SRC-001/002/003`), đánh giá độ tin cậy 1–5 và theo dõi BĐS thuộc nguồn. *User Story:* Là người quản lý BĐS, tôi muốn quản lý danh sách nguồn hàng và điểm tin cậy để biết nguồn nào uy tín. | `P0` / `S` | `PBI-002` | `AC-003` *(thiếu khối G/W/T)* | `SOURCE_SPEC.md` (`FEAT-SRC-01`), `DATA_DICTIONARY.md` (`PropertySource`) |
| **PBI-004** | **Property CRUD, Media & Custom Fields** | Quản lý hồ sơ BĐS (`SALE`/`RENT`, 12 loại hình cấu hình động, Custom Fields, 2 chiều trạng thái độc lập, upload nhiều ảnh & PDF/tài liệu cục bộ + metadata SQLite, Soft Delete). *User Story:* Là người quản lý BĐS, tôi muốn nhập và quản lý đầy đủ thông tin, ảnh, tài liệu và thuộc tính mở rộng cho từng BĐS. | `P0` / `L` | `PBI-003` | `AC-004` | `PROPERTY_SPEC.md` (`FEAT-PROP-01`), `DATA_DICTIONARY.md` (`Property`, `PropertyTypeConfig`, `PropertyLocation`, `PropertyFeature`, `PropertyMedia`), `WF_PROPERTY_LIST_AND_FORM.md` |
| **PBI-005** | **Property Verification** | Xác minh 4 trạng thái độc lập (`VerificationStatus`) và 6 nhóm xác minh chuẩn trên `PROP-002`, lưu `VerifiedAt`. *User Story:* Là người quản lý BĐS, tôi muốn đánh dấu xác minh từng nhóm thông tin để kiểm soát độ tin cậy nguồn hàng. | `P0` / `M` | `PBI-004` | `AC-005` | `PROPERTY_SPEC.md` (`FEAT-PROP-02`), `DATA_DICTIONARY.md` (`PropertyVerification`), `WF_PROPERTY_DETAIL.md` |
| **PBI-006** | **Property Change History** | Tự động ghi vết lịch sử thay đổi quan trọng (giá, `AvailabilityStatus`, `VerificationStatus`, sự kiện gộp/Undo Merge) dạng append-only. *User Story:* Là người quản lý BĐS, tôi muốn xem lại mọi biến động giá và trạng thái của BĐS theo thời gian. | `P0` / `S` | `PBI-004` | `AC-006` | `PROPERTY_SPEC.md` (`FEAT-PROP-01`), `DATA_DICTIONARY.md` (`PropertyHistory`) |

---

## 3. Cross-document Consistency Review

| Hạng mục đối chiếu | Kết quả | Phát hiện cụ thể (File & Heading) |
|---|---|---|
| **Backlog ↔ Acceptance Criteria** | **Minor Gap** | `09_MVP_Planning/PRODUCT_BACKLOG.md` (Mục 2) tham chiếu `AC-002` (`PBI-002`) và `AC-003` (`PBI-003`), nhưng `09_MVP_Planning/ACCEPTANCE_CRITERIA.md` (Mục 1) chỉ liệt kê `AC-001`, `AC-004`, `AC-005`, `AC-006`... Cần bổ sung tiêu chí kiểm thử cụ thể cho `PBI-002` và `PBI-003` trước khi nghiệm thu Wave 1. |
| **PRD ↔ Functional Spec (`PBI-001`)** | **Minor Gap** | `02_Product_Requirements/PRD.md` (`FR-AUTH-01`) và `10_Technical_Architecture/SECURITY.md` (Mục 1.2) đã định nghĩa yêu cầu Auth, nhưng chưa quy định thông số cụ thể cho **session timeout** (ví dụ 8 giờ / 24 giờ) và **ngưỡng rate-limit đăng nhập sai** (ví dụ 5 lần / 15 phút). |
| **Property Media (`PBI-004`) ↔ Security** | **Minor Gap** | `05_Data_Architecture/DATA_DICTIONARY.md` (Mục 1.5 `PropertyMedia`) và `10_Technical_Architecture/SECURITY.md` (Mục 1.4) yêu cầu kiểm tra MIME và giới hạn dung lượng upload, nhưng chưa chốt con số giới hạn dung lượng tối đa cho từng ảnh/PDF (ví dụ `10MB`/`20MB`). |
| **Data Architecture (v2.1) ↔ Wave 1 PBIs** | **PASS** | Toàn bộ 10 bảng dữ liệu của Wave 1 đã đồng bộ 100% giữa `DOMAIN_MODEL.md` v2.1, `ERD.md` v2.1 và `DATA_DICTIONARY.md` v2.1. |
| **UX / Design System ↔ Wave 1 PBIs** | **PASS** | `UX_SPECIFICATION.md`, `DESIGN_TOKENS.md`, `COMPONENT_SPEC.md` và `WF_PROPERTY_LIST_AND_FORM.md`, `WF_PROPERTY_DETAIL.md` khớp hoàn toàn với `PBI-002`–`PBI-006`. |

---

## 4. Technical Implementation Design (Approved Tech Stack)

Tuân thủ [10_Technical_Architecture/TECH_STACK.md](./10_Technical_Architecture/TECH_STACK.md) v2.0 và [10_Technical_Architecture/SYSTEM_ARCHITECTURE.md](./10_Technical_Architecture/SYSTEM_ARCHITECTURE.md) v2.0:

### 4.1. Cấu trúc thư mục đề xuất (Modular Monolith)
```text
app/
├── frontend/                  # React + TypeScript + Vite + Tailwind + Radix/shadcn + TanStack Table
│   └── src/
│       ├── components/ui/     # Design System components (Button, Input, DataTable, Drawer, Modal, Badge, Tabs...)
│       ├── layouts/           # AppShell (Sidebar 7 mục MVP, Topbar, Breadcrumb, GlobalSearch, QuickActions)
│       ├── modules/           # auth/, sources/, properties/, settings/
│       └── shared/            # apiClient, i18n (100% tiếng Việt qua translation keys), formatters (VND, m², DD/MM/YYYY)
└── backend/                   # Node.js + TypeScript + Fastify
    ├── src/
    │   ├── core/              # db (SQLite WAL + Drizzle), authMiddleware, errorHandler, logger, envConfig
    │   └── modules/           # auth/, sources/, properties/, settings/ (mỗi module: routes, service, repo, zod schema)
    └── data/                  # db/app.sqlite, media/, documents/, logs/ (nằm trong .gitignore)
```

### 4.2. Validation, Error Handling, Security & Logging
- **Validation:** 100% request body/params/query kiểm tra bằng `Zod` tại Fastify route layer.
- **Error Handling:** Global Fastify Error Handler trả về envelope thống nhất `{ error: { code, message, details } }` bằng tiếng Việt.
- **Security:** Bind chỉ `127.0.0.1`; Argon2id/bcrypt cho `PasswordHash`; `HttpOnly + SameSite=Strict` cookie + kiểm tra `Origin`/`Referer` + CSRF token; `PRAGMA foreign_keys = ON`; kiểm tra MIME + magic bytes cho ảnh/PDF upload.
- **Logging:** Pino structured JSON log xoay vòng theo ngày, tuyệt đối không log mật khẩu/cookie.

---

## 5. Database & API Design Considerations

### 5.1. Thứ tự Drizzle Migration cho Wave 1 (Chỉ tạo bảng thuộc Wave 1)
1. **Migration 001 (Auth & Settings):** `user_accounts`, `system_settings`, `property_type_configs` (+ seed 12 loại hình BĐS mặc định theo `OQ-05`).
2. **Migration 002 (Source):** `property_sources`.
3. **Migration 003 (Property Core):** `properties` (kèm `AvailabilityStatus` 6 giá trị & `VerificationStatus` 4 giá trị), `property_locations`, `property_features`, `property_media`, `property_verifications`, `property_histories`.
4. **Cấu hình SQLite khởi động:** Bật `PRAGMA journal_mode = WAL;` và `PRAGMA foreign_keys = ON;`.

### 5.2. Hợp đồng API dự kiến (`/api/v1/*`)
- **Auth (`PBI-001`):** `GET /api/v1/auth/status`, `POST /api/v1/auth/setup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `PUT /api/v1/auth/password`.
- **Global Search (`PBI-002`):** `GET /api/v1/search?q=...` (Wave 1 tìm trên `properties` & `property_sources`; mở rộng `customers` ở Wave 3).
- **Sources (`PBI-003`):** `GET/POST /api/v1/sources`, `GET/PATCH/DELETE /api/v1/sources/:id`.
- **Property Types & Custom Fields (`PBI-004`):** `GET/POST/PATCH /api/v1/property-types`, `GET/PUT /api/v1/settings/custom-fields`.
- **Properties (`PBI-004`–`PBI-006`):** `GET/POST /api/v1/properties`, `GET/PATCH/DELETE /api/v1/properties/:id`, `POST/DELETE /api/v1/properties/:id/media`, `GET/PUT /api/v1/properties/:id/verifications`, `GET /api/v1/properties/:id/history`.

---

## 6. Dependency Graph (Wave 1)

```mermaid
flowchart TD
    W0["Wave 0: Project Scaffolding (Vite/Fastify/SQLite WAL/Drizzle/Design Tokens)"]
    W0 --> PBI001["PBI-001: Single-user Auth"]
    PBI001 --> PBI002["PBI-002: App Shell & Navigation"]
    PBI002 --> PBI003["PBI-003: Source Profile CRUD"]
    PBI003 --> PBI004A["PBI-004a: Property Core CRUD + 12 Types"]
    PBI004A --> PBI004B["PBI-004b: Custom Fields (SET-002)"]
    PBI004A --> PBI004C["PBI-004c: Property Media & PDF Local Upload"]
    PBI004A --> PBI005["PBI-005: Property Verification (6 nhóm)"]
    PBI004A --> PBI006["PBI-006: Property Change History (Append-only)"]
```

---

## 7. Recommended Implementation Sequence

Khuyến nghị chia nhỏ `PBI-004` (độ phức tạp `L`) thành 3 sub-tasks (`4a`, `4b`, `4c`) để giảm rủi ro và kiểm thử từng phần:

1. **Bước 0 — Foundation Scaffolding:** Khởi tạo monorepo `frontend/` + `backend/`, SQLite WAL + Drizzle, Design Tokens, Global Error Handler & i18n keys tiếng Việt.
2. **Bước 1 — `PBI-001` (Auth):** Bắt buộc làm đầu tiên vì mọi API và màn hình đều phụ thuộc middleware xác thực.
3. **Bước 2 — `PBI-002` (App Shell):** Dựng Sidebar 7 mục MVP, Topbar, Breadcrumb, Global Search shell, Quick Actions.
4. **Bước 3 — `PBI-003` (Source Profile):** Làm trước `PBI-004` vì hồ sơ BĐS cần chọn `Source Profile`.
5. **Bước 4 — `PBI-004a` (Property Core CRUD + 12 Property Types):** Tạo/sửa/xóa mềm BĐS, 2 chiều trạng thái độc lập, đơn giá/m², danh sách `PROP-001` & chi tiết `PROP-002`.
6. **Bước 5 (Có thể làm song song) — `PBI-004b` (Custom Fields) + `PBI-004c` (Media/PDF Upload) + `PBI-005` (Verification 6 nhóm) + `PBI-006` (Change History):** Đều phụ thuộc `PBI-004a` nhưng độc lập nhau về bảng và tab giao diện.

---

## 8. Testing & Acceptance Strategy

| PBI | Lớp kiểm thử chính | Tiêu chí kiểm chứng cụ thể |
|---|---|---|
| **PBI-001** | Unit + API + Security | Mật khẩu được băm (không lưu plaintext); truy cập API khi chưa login trả `401`; sai mật khẩu bị từ chối & rate-limit; đổi mật khẩu thành công. |
| **PBI-002** | Frontend + E2E | Sidebar hiển thị đúng 7 mục MVP (không có Marketing/Transaction); `Ctrl+K` mở Global Search; Breadcrumb & Quick Actions hoạt động đúng. |
| **PBI-003** | API + DB + Frontend | Tạo/sửa/xóa mềm `PropertySource`; `TrustScore` chỉ nhận `1–5`; xóa mềm không làm mất tham chiếu BĐS. |
| **PBI-004** | Unit + API + DB + E2E | Validate `SALE`/`RENT` + `AvailabilityStatus` nhất quán; định dạng VND/m² chuẩn VN; upload ảnh/PDF lưu file vào `./data/media/` & `./data/documents/` kèm SHA-256 trong SQLite (không lưu binary trong SQLite); từ chối file sai MIME/quá dung lượng. |
| **PBI-005** | API + DB + Frontend | Cập nhật độc lập 6 nhóm xác minh & `VerificationStatus` mà không làm thay đổi `AvailabilityStatus`; lưu `VerifiedAt`. |
| **PBI-006** | Integration + DB | Thay đổi `PriceVnd`, `AvailabilityStatus`, `VerificationStatus` tự động sinh bản ghi `PropertyHistory`; không có endpoint xóa bản ghi lịch sử. |

---

## 9. Technical Risks

- **Đánh giá tác động của `TQ-01` & `TQ-02` (Giữ nguyên trạng thái `OPEN`):**
  - `TQ-01` (Duplicate Detection thresholds) chỉ ảnh hưởng `PBI-010` (**Wave 2**) → **Không chặn Wave 1**.
  - `TQ-02` (Crawler website adapters & ToS) chỉ ảnh hưởng `PBI-011` (**Wave 2**) → **Không chặn Wave 1**.
- **Rủi ro kỹ thuật riêng của Wave 1:**
  1. **File mồ côi giữa SQLite và thư mục `./data/media/` (`PBI-004c`):** Nếu ghi file thành công nhưng insert SQLite lỗi (hoặc ngược lại) → Giảm thiểu bằng pattern ghi file tạm → transaction SQLite → dọn file nếu rollback.
  2. **Đường dẫn file trên Windows (`\` vs `/`):** Luôn chuẩn hóa `RelativeFilePath` trong SQLite dùng dấu `/` và kiểm tra path traversal (`..`) khi đọc/ghi file.
  3. **Khóa file SQLite trên Windows:** Bật `WAL` mode và `busy_timeout` ngay khi khởi tạo kết nối.

---

## 10. Open Questions for Project Owner (Quyết định nhỏ trước khi code Wave 1)

### Q1 — Thời lượng Session Timeout & Ngưỡng Rate-limit Đăng nhập (`PBI-001`)
- **Phương án A (Đề xuất):** Session timeout `24 giờ` (sliding), khóa tạm `15 phút` sau `5 lần` đăng nhập sai. *Ưu:* Cân bằng tiện lợi cho single-user local và an toàn.
- **Phương án B:** Session timeout ngắn `2 giờ`, khóa `30 phút` sau `3 lần` sai. *Nhược:* Gây bất tiện phải đăng nhập lại nhiều lần trong ngày làm việc.
- **Hệ quả nếu chưa chốt:** Dev sẽ phải chọn giá trị mặc định tạm trong `.env`.

### Q2 — Giới hạn dung lượng Upload Ảnh & PDF (`PBI-004c`)
- **Phương án A (Đề xuất):** Ảnh tối đa `10 MB/ảnh` (JPG/PNG/WebP), PDF tối đa `20 MB/file`. *Ưu:* Đủ cho ảnh chụp điện thoại và sổ hồng/hồ sơ PDF, tránh phình dung lượng Backup.
- **Phương án B:** Không giới hạn cứng. *Nhược:* Dễ làm chậm thao tác Backup cục bộ hàng ngày.

### Q3 — Bổ sung `AC-002` & `AC-003` vào `ACCEPTANCE_CRITERIA.md`
- **Đề xuất:** Cho phép bổ sung khối `Given / When / Then` cho `AC-002` (App Shell) và `AC-003` (Source Profile) trước khi nghiệm thu Wave 1 (hiện chưa chỉnh sửa để tuân thủ quy tắc không sửa tài liệu locked).

---

## 11. Implementation Readiness Assessment

| PBI | Trạng thái | Lý do & Bằng chứng |
|---|---|---|
| **PBI-001 (Auth)** | **READY WITH LIMITATIONS** | Đủ yêu cầu trong `PRD.md` & `SECURITY.md`; chỉ cần chốt Q1 (session timeout/rate-limit). |
| **PBI-002 (App Shell)** | **READY WITH LIMITATIONS** | Đủ thiết kế trong `SITEMAP.md`, `NAVIGATION.md`, `COMPONENT_SPEC.md`; thiếu khối `AC-002` chính thức (Q3). |
| **PBI-003 (Source CRUD)** | **READY WITH LIMITATIONS** | Đủ đặc tả `FEAT-SRC-01` & bảng `PropertySource`; thiếu khối `AC-003` chính thức (Q3). |
| **PBI-004 (Property CRUD + Media + Custom Fields)** | **READY WITH LIMITATIONS** | Đủ đặc tả & schema v2.1; cần chốt giới hạn dung lượng upload ảnh/PDF (Q2). |
| **PBI-005 (Verification)** | **READY** | Đủ 4 trạng thái, 6 nhóm xác minh, schema `PropertyVerification`, wireframe `WF_PROPERTY_DETAIL.md` & `AC-005`. |
| **PBI-006 (Change History)** | **READY** | Đủ quy tắc append-only, schema `PropertyHistory` & `AC-006`. |

---

## 12. Recommended Next Actions

1. Project Owner review báo cáo này trên nhánh `review/implementation-wave-1-readiness`.
2. Project Owner xác nhận 3 điểm nhỏ (Q1, Q2, Q3) và cấp **Implementation Authorization** cho **Wave 1**.
3. Sau khi có phê duyệt, khởi tạo dự án theo Bước 0 (Foundation Scaffolding) và triển khai tuần tự `PBI-001` → `PBI-006`.

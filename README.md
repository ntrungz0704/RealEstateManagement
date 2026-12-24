# RealEstateManagement — Personal Real Estate Brokerage Operating System

> **Baseline đã kiểm chứng (`main`):** `b74e107ba257e87a1f0fb005bd632d99b60ecd5f` (sau `WP-IMAGE-02`, `WP-EXT-01/02`, và `Universal Master QA Remediation` PR #35 ngày 2026-12-24)  
> **Trạng thái Clone-to-Run:** `PASS WITH LIMITATIONS` (đã xác minh clone sạch, `npm ci`, build, khởi tạo SQLite mới, First-Time Setup, persistence sau restart và `52/52` frontend tests trên Windows 11; chưa kiểm chứng trên VM Windows tách rời).  
> **Triển khai sản xuất (Production Deployment):** Vận hành cục bộ (`127.0.0.1`) — chưa deploy cloud.

---

## 1. Tổng quan sản phẩm (Product Overview)

**RealEstateManagement** là **Personal Real Estate Brokerage Operating System** dành cho môi giới bất động sản độc lập tại Việt Nam:

- **Local-first:** Chạy trực tiếp trên máy tính cá nhân (`127.0.0.1`), dữ liệu SQLite cục bộ.
- **Free-first:** Ưu tiên công cụ mã nguồn mở, không phụ thuộc thuê bao SaaS/cloud.
- **Single-user:** Một tài khoản quản trị cục bộ (`username/password`), không multi-tenant.
- **Vietnamese-first:** Giao diện và chuẩn hóa dữ liệu tiếng Việt.
- **Desktop-first, responsive:** Đã kiểm chứng responsive & accessibility trên Mobile (`375×812`), Tablet (`768×1024`), Laptop (`1280×800`) và Desktop (`1440×900`).
- **Không phải marketplace công khai, không phải SaaS multi-tenant.**

---

## 2. Technology Stack

- **Frontend (`app/frontend`):** React 19, TypeScript, Vite 6, Tailwind CSS, TanStack Query, TanStack Table, React Router 7, Lucide Icons, Vitest + Testing Library.
- **Backend (`app/backend`):** Node.js, TypeScript, Fastify 5 (`@fastify/cors`, `@fastify/multipart`), Drizzle ORM, `@libsql/client` (SQLite WAL + FTS5), Zod, Vitest.
- **Browser Extension (`app/extension`):** Chrome / Edge / Cốc Cốc Manifest V3 extension hỗ trợ trích xuất tin đăng BĐS và xuất file Excel `.xlsx` cục bộ.
- **Data Import & Media:** `exceljs ^4.4.0`, `papaparse ^5.7.2`, `sharp ^0.35.6` (WebP thumbnail cache).

---

## 3. Luồng nghiệp vụ & Trạng thái các phân hệ

```text
Browser Extension / Web Scanner / Excel-CSV Import → Canonical Ingestion & TQ-01 Duplicate Check → Property Management → Customer CRM → Customer Fit Score → Shortlist → Marketing Studio → Viewings → Deals → Commission & Finance
```

| Phân hệ | Trạng thái thực tế tại `b74e107` |
|---|---|
| **Auth & Security** | Đã triển khai & kiểm thử (First-Time Setup `/setup`, session cookie `HttpOnly; SameSite=Strict`, lockout chống brute-force, `ALLOWED_EXTENSION_IDS` fail-closed). |
| **Property Management (`/properties`)** | Đã triển khai & kiểm thử (12 loại hình, 6 trạng thái khả dụng, 4 trạng thái xác minh, FTS5 tiếng Việt, lịch sử thay đổi, tùy biến cột bảng). |
| **Source Management (`/sources`)** | Đã triển khai & kiểm thử (CRUD nguồn hàng, soft-delete, theo dõi xuất xứ). |
| **Customer CRM, Fit Score & Shortlist** | Đã triển khai & kiểm thử (tách tên/địa bàn, chấm điểm phù hợp, shortlist so sánh). |
| **Viewings & Deals (`/viewings`, `/deals`)** | Đã triển khai & kiểm thử (lịch xem nhà thực tế tách biệt lịch hẹn, quản lý giao dịch theo giai đoạn, ràng buộc chuyển trạng thái tuần tự). |
| **Finance & Commission (`/finance`)** | Đã triển khai (thiết lập hoa hồng `rate_bps` 0–10000, VND integer, ghi nhận thu từng phần, hủy `void` không hard-delete, sổ thu chi, `GET /api/v1/finance/summary`). *Lưu ý: Chia hoa hồng chi tiết cho nhiều người (`WP-FIN-02`) chưa triển khai.* |
| **Property Image Intelligence & Marketing Studio** | Đã triển khai (`property_images` với 5 chiều quyền fail-closed, SSRF protection, WebP thumbnail cache, Marketing Studio template xác định, và Authorized Marketing Image Picker `WP-IMAGE-02`). |
| **Data Ingestion (Excel/CSV & Web Scanner)** | Đã triển khai (Excel/CSV multi-sheet & auto-header detection, chunk import 200 dòng có idempotency, Web Scanner có phân loại lỗi `ANTI_BOT_CHALLENGE`, `FETCH_TIMEOUT`, `RATE_LIMITED`, v.v.). |
| **Browser Extension (`app/extension`)** | Đã triển khai (Manifest V3 cho Chrome/Edge/Cốc Cốc, hỗ trợ 6 adapter BĐS Việt Nam + Universal Auto-Parser, Fingerprint Delta Scan, và xuất `.xlsx` cục bộ). |
| **Backup & Restore (`/settings`)** | Đã triển khai (sao lưu/khôi phục SQLite cục bộ). |

---

## 4. Hướng dẫn cài đặt & khởi chạy từ đầu (Windows Clone-to-Run)

### 4.1. Yêu cầu môi trường (Prerequisites)

- **Hệ điều hành:** Windows 10 / Windows 11 (PowerShell 5.1+ hoặc Windows Terminal).
- **Node.js:** Khuyến nghị **Node.js 22 LTS trở lên** (đã xác minh chạy ổn định trên Node `v26.14.0` / npm `11.21.3`).
- **Git:** Phiên bản mới nhất.

### 4.2. Clone & cài đặt dependencies

```powershell
git clone https://github.com/ntrungz0704/RealEstateManagement.git
cd RealEstateManagement
npm ci
```

### 4.3. Cấu hình biến môi trường

Sao chép file mẫu cấu hình cho backend (tùy chọn — nếu không tạo `.env`, backend vẫn dùng giá trị mặc định an toàn cho `127.0.0.1:3001`):

```powershell
Copy-Item app\backend\.env.example app\backend\.env
```

Các biến chính trong `app/backend/.env.example`:
- `HOST=127.0.0.1` (giữ nguyên cho chế độ local-first)
- `PORT=3001`
- `DATABASE_PATH=./data/db/app.sqlite`
- `ALLOWED_EXTENSION_IDS=` *(chỉ cần điền ID 32 ký tự của Extension khi muốn kết nối Browser Extension trực tiếp vào backend)*

### 4.4. Build & Khởi tạo Database mới

Database SQLite (`app/backend/data/db/app.sqlite`) được **tự động khởi tạo cùng toàn bộ 39 bảng, chỉ mục, WAL mode và FTS5** ngay trong lần khởi động đầu tiên của backend — không cần chạy lệnh migrate thủ công.

```powershell
# Build cả backend và frontend
npm run build
```

### 4.5. Khởi chạy ứng dụng

Mở **2 cửa sổ PowerShell** tại thư mục gốc `RealEstateManagement`:

```powershell
# Cửa sổ 1 — Chạy Backend (http://127.0.0.1:3001)
npm run dev:backend
```

```powershell
# Cửa sổ 2 — Chạy Frontend (http://127.0.0.1:5173)
npm run dev:frontend
```

Kiểm tra nhanh backend health:
```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/v1/health
```
Kết quả mong đợi: `status: "ok"`, `database.ok: true`, `journalMode: "wal"`, `foreignKeys: 1`, `fts5Supported: true`.

### 4.6. Thiết lập lần đầu (First-Time Setup)

1. Mở trình duyệt và truy cập `http://127.0.0.1:5173`.
2. Trên database mới, ứng dụng tự động chuyển sang màn hình **Thiết lập tài khoản quản trị lần đầu (`/setup`)**.
3. Tạo tài khoản `username` và mật khẩu (tối thiểu 8 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt).
4. Đăng nhập và bắt đầu sử dụng các phân hệ.

### 4.7. Cài đặt Browser Extension (Tùy chọn)

1. Mở `chrome://extensions` (Chrome), `edge://extensions` (Edge) hoặc `coccoc://extensions` (Cốc Cốc).
2. Bật **Developer mode (Chế độ dành cho nhà phát triển)**.
3. Chọn **Load unpacked (Tải tiện ích đã giải nén)** và trỏ tới thư mục `app/extension`.
4. Nếu cần gửi dữ liệu trực tiếp về backend local, sao chép **ID 32 ký tự** của Extension vào `ALLOWED_EXTENSION_IDS=<extension-id>` trong `app/backend/.env` rồi khởi động lại backend.

---

## 5. Lệnh kiểm thử & kiểm tra chất lượng

```powershell
# Typecheck toàn bộ workspace
npm run typecheck

# Chạy unit/integration tests (backend + frontend)
npm run test

# Chạy riêng frontend tests (52 tests)
npm test --workspace=app/frontend

# Build production
npm run build
```

---

## 6. Xử lý sự cố thường gặp (Troubleshooting)

- **Cổng `3001` hoặc `5173` đang bị chiếm:** Đổi `PORT` trong `app/backend/.env` hoặc tắt tiến trình Node cũ đang chạy nền.
- **Lỗi đăng nhập sau nhiều lần thử sai:** Cơ chế chống brute-force mặc định khóa `15` phút sau `5` lần sai (`LOGIN_MAX_ATTEMPTS=5`, `LOGIN_LOCKOUT_MINUTES=15`).
- **Extension không gửi được dữ liệu về backend:** Kiểm tra đã cấu hình đúng `ALLOWED_EXTENSION_IDS` trong `app/backend/.env` và đã khởi động lại backend.
- **Không thấy dữ liệu trên máy mới:** Đây là ứng dụng local-first; bản clone mới bắt đầu với database trống sạch, bạn có thể nhập dữ liệu qua `/collection/import` (Excel/CSV) hoặc khôi phục file backup SQLite tại `/settings`.

---

## 7. Quy tắc an toàn (Safety Boundaries)

- **Human Review & Confirm bắt buộc:** Không tự động merge hoặc ghi đè hồ sơ BĐS đã xác minh.
- **Image Permission Fail-Closed:** Mọi ảnh phát hiện từ nguồn ngoài mặc định `PERMISSION_REQUIRED` / `NOT_ALLOWED`; không tự động cấp quyền tái sử dụng thương mại.
- **Không tự động đăng bài marketing hoặc gửi tin nhắn khách hàng.**
- **Không vượt tường đăng nhập, CAPTCHA, Cloudflare hoặc cơ chế chống bot.**

---

## 8. Tài liệu quản trị & Roadmap

- [CONTINUOUS_MVP_COMPLETION_TRACKER.md](docs/roadmap/CONTINUOUS_MVP_COMPLETION_TRACKER.md)
- [WP-GOV-01_FINAL_AUDIT_REPORT.md](docs/roadmap/WP-GOV-01_FINAL_AUDIT_REPORT.md)
- [MASTER_PRODUCT_BACKLOG.md](docs/roadmap/MASTER_PRODUCT_BACKLOG.md)
- [MASTER_PRODUCT_ROADMAP.md](docs/roadmap/MASTER_PRODUCT_ROADMAP.md)
- [OPEN_DECISIONS_REGISTER.md](docs/roadmap/OPEN_DECISIONS_REGISTER.md)
- [CANONICAL_PROPERTY_DATA_DICTIONARY.md](docs/data-dictionary/CANONICAL_PROPERTY_DATA_DICTIONARY.md)

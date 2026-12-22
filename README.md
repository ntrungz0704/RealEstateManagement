# RealEstateManagement — Personal Real Estate Brokerage Operating System

> **Trạng thái quản trị (`main`):** `6e9c95cdd349e6a6a85cd1461820deec70e8d6c8` (đồng bộ theo kiểm toán `WP-GOV-01` ngày 2026-12-22)  
> **Triển khai sản xuất (Production Deployment):** Chưa cấp phép — vận hành cục bộ (`127.0.0.1`).

---

## 1. Tổng quan sản phẩm (Product Overview)

**RealEstateManagement** là **Personal Real Estate Brokerage Operating System** dành cho môi giới bất động sản độc lập tại Việt Nam:

- **Local-first:** Chạy trực tiếp trên máy tính cá nhân (`127.0.0.1`), dữ liệu SQLite cục bộ.
- **Free-first:** Ưu tiên công cụ mã nguồn mở, không phụ thuộc thuê bao SaaS/cloud.
- **Single-user:** Một tài khoản quản trị cục bộ (`username/password`), không multi-tenant.
- **Vietnamese-first:** Giao diện và chuẩn hóa dữ liệu tiếng Việt.
- **Desktop-first, responsive:** Tối ưu làm việc hàng ngày trên desktop, hỗ trợ responsive.
- **Không phải marketplace, không phải nền tảng đăng tin công khai, không phải SaaS cloud-first.**

---

## 2. Technology Stack (Đã xác minh từ mã nguồn)

- **Frontend (`app/frontend`):** React 19, TypeScript, Vite 6, Tailwind CSS, TanStack Query, TanStack Table, React Router 7, Lucide Icons, Vitest + Testing Library.
- **Backend (`app/backend`):** Node.js, TypeScript, Fastify 5 (`@fastify/cors`, `@fastify/multipart`), Drizzle ORM, `@libsql/client` (SQLite WAL + FTS5), Zod, Vitest.
- **Data Import & Media:** `exceljs ^4.4.0`, `papaparse ^5.7.2`, `sharp ^0.35.6` (WebP thumbnail cache).

---

## 3. Luồng nghiệp vụ cốt lõi (Core Workflow)

```text
Collection / Excel Import → Property Management → Customer CRM → Customer Fit Score → Shortlist → Marketing Studio → Viewings → Deals → Commission & Finance
```

- **Đã triển khai & kiểm thử:** Auth, Property Management (12 loại hình, 6 trạng thái khả dụng, 4 trạng thái xác minh, FTS5 tiếng Việt, lịch sử), Source Management, Customer CRM, Customer Fit Score, Shortlist, Viewings, Deals, Backup/Restore.
- **Đã triển khai, chưa nghiệm thu (`NOT_ACCEPTED`):** Finance & Commission (`WP-11C` — chờ UAT nghiệm thu chính thức từ Project Owner).
- **Triển khai một phần (`PARTIALLY_IMPLEMENTED`):** Excel/CSV Import, Web Scanner (`WP-08`), Property Image Intelligence (`WP-IMAGE-01A–01E`), Marketing Studio, Operational Dashboard.
- **Chưa triển khai (`NOT_STARTED` / `PLANNED` / `DEFERRED`):** Multi-participant Commission (`WP-FIN-02`), Dashboard Cashflow Integration (`WP-DASH-02`), Workbook Structure Analyzer (`WP-EXCEL-02A/02B`), Multi-website Adapters (`WP-WEB-01A–01D`), Marketing Image Picker (`WP-IMAGE-01G`), Existing Property Image Backfill (`WP-IMAGE-01H`), Event-driven Cross-module Automation (`WP-AUTO-01`), Browser Extension (`WP-EXT-01A–01D` — `DEFERRED`).

---

## 4. Trạng thái chi tiết các phân hệ trọng tâm

### 4.1. Property Image Intelligence
- **Đã có trên `main` (`WP-IMAGE-01A–01E`, PR #25–#28):** Bảng `property_images` với 5 chiều quyền độc lập (`authorizationStatus`, `displayPermission`, `cachePermission`, `retentionPermission`, `commercialReusePermission`), `ImageFetchService` chống SSRF/DNS-rebinding + kiểm tra magic bytes, `ThumbnailCacheService` WebP LRU 500 MB (`Cache-Control: no-store`), Gallery UI và review ảnh khi thu thập.
- **Đang chờ PR (`READY_FOR_PR`):** `WP-IMAGE-01F` (nhánh `feat/wp-image-01f-excel-csv-image-discovery` — đọc cột URL ảnh từ Excel/CSV).
- **Chưa triển khai:** `WP-IMAGE-01G` (chọn ảnh đã cấp quyền thương mại cho Marketing Studio), `WP-IMAGE-01H` (backfill ảnh cho kho BĐS hiện hữu).

### 4.2. Marketing Studio
- **Đã có:** Bộ sinh nội dung **template xác định (`DETERMINISTIC_TEMPLATE`)** — **không phải AI/LLM** — hỗ trợ 5 nền tảng (`FACEBOOK_GROUPS`, `ZALO`, `TIKTOK`, `CHOTOT`, `BATDONGSAN`), 6 mục đích, 10 nhóm khách hàng, kiểm tra chất lượng biên tập/pháp lý và lưu bản nháp (`marketing_drafts`). Đăng bài/gửi tin hoàn toàn thủ công.
- **Chưa có:** Marketing Workspace tập trung (`WP-MKT-01`), chọn ảnh thương mại (`WP-IMAGE-01G`/`WP-MKT-02`), lịch nội dung/chiến dịch (`WP-MKT-04`), theo dõi hiệu quả (`WP-MKT-05`).

### 4.3. Finance & Commission (`NOT_ACCEPTED`)
- **Đã có:** Thiết lập hoa hồng (`rate_bps` 0–10000, VND kiểu integer, `splitOutVnd <= expectedGrossVnd`), ghi nhận thu hoa hồng từng phần, hủy/hoàn tác (`void`, không hard-delete), sổ thu chi (`financial_transactions`) và tổng hợp dòng tiền (`getCashflowSummary`).
- **Giới hạn & Chưa có:** Chưa có nghiệm thu UAT chính thức (`WP-11C-UAT`); **chưa hỗ trợ chia hoa hồng chi tiết cho nhiều người** (hiện chỉ có 1 cột tổng `split_out_vnd` — thuộc `WP-FIN-02`); **chưa tích hợp dòng tiền vào Dashboard** (`WP-DASH-02`).

### 4.4. Data Ingestion (Excel/CSV & Web Scanner)
- **Excel/CSV hiện tại:** Hỗ trợ `.xlsx` và `.csv` (tối đa 10 MB), preset Thiên Khôi 29 cột, import theo chunk 200 dòng có idempotency. **Giới hạn:** chỉ đọc sheet đầu tiên, header cố định dòng 1, mất hyperlink, chưa xử lý merged cells và ảnh nhúng (`WP-EXCEL-02A/02B`).
- **Web Scanner hiện tại:** Chỉ có `generic-html.adapter.ts` fallback cho quét 1 URL; **chưa có adapter riêng cho từng website BĐS** (`WP-WEB-01A–01D`).
- **Browser Extension:** `DEFERRED` (chỉ xem xét sau khi kiểm chứng Web Scanner trên website thực tế).

---

## 5. Cài đặt & Chạy phát triển (Installation & Development)

Scripts xác minh từ [package.json](package.json):

```bash
# Chạy backend cục bộ (Fastify)
npm run dev:backend

# Chạy frontend cục bộ (Vite — http://127.0.0.1:5173)
npm run dev:frontend

# Kiểm tra kiểu dữ liệu (Typecheck)
npm run typecheck

# Chạy kiểm thử (Vitest)
npm run test

# Build backend & frontend
npm run build
```

---

## 6. Giới hạn & Quy tắc an toàn (Limitations & Safety)

- **Human Review & Confirm bắt buộc:** Không tự động merge hoặc ghi đè hồ sơ BĐS đã xác minh.
- **Image Permission Fail-Closed:** Mọi ảnh phát hiện từ nguồn ngoài mặc định `PERMISSION_REQUIRED` / `NOT_ALLOWED`; không tự động tải hàng loạt, không tự chọn ảnh đại diện, không tự cấp quyền tái sử dụng thương mại.
- **Không tự động đăng bài marketing hoặc gửi tin nhắn khách hàng.**
- **Không vượt tường đăng nhập, CAPTCHA, Cloudflare hoặc cơ chế chống bot.**
- **Không suy diễn pháp lý hoặc quy hoạch** ngoài dữ liệu nguồn đã ghi nhận.

---

## 7. Tài liệu quản trị & Roadmap

- [CONTINUOUS_MVP_COMPLETION_TRACKER.md](docs/roadmap/CONTINUOUS_MVP_COMPLETION_TRACKER.md)
- [WP-GOV-01_FINAL_AUDIT_REPORT.md](docs/roadmap/WP-GOV-01_FINAL_AUDIT_REPORT.md)
- [MASTER_PRODUCT_BACKLOG.md](docs/roadmap/MASTER_PRODUCT_BACKLOG.md)
- [MASTER_PRODUCT_ROADMAP.md](docs/roadmap/MASTER_PRODUCT_ROADMAP.md)
- [OPEN_DECISIONS_REGISTER.md](docs/roadmap/OPEN_DECISIONS_REGISTER.md)
- [CANONICAL_PROPERTY_DATA_DICTIONARY.md](docs/data-dictionary/CANONICAL_PROPERTY_DATA_DICTIONARY.md)

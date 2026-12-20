# OWNER DECISION LOG — LEGACY CONSOLIDATION (`OD-LEG-01`..`OD-LEG-03`)

> **Traceability:** Quyết định chính thức của Project Owner dựa trên `WP-LEGACY-01` (`research/wp-legacy-01-product-discovery` @ `dafc81b573079d7086b0632757fbea905609300c`).
> **Nguyên tắc:** Phê duyệt lộ trình (`APPROVED FOR ROADMAP`) **không** đồng nghĩa với phê duyệt triển khai code (`APPROVED FOR IMPLEMENTATION`).

| Decision ID | Topic | Official Status | Scope & Constraints | Implementation Authorized? |
|---|---|---|---|---|
| **OD-LEG-01** | **WP-12 — Listing Drafts & Content Generation** | `APPROVED FOR ROADMAP` | Tạo mô tả ngắn/chi tiết (Facebook, Zalo, web BĐS) từ dữ liệu Property hiện có; sửa thủ công, lưu/quản lý bản nháp; local-first, free-first, không copy code legacy, không auto-publish ra ngoài, không bắt buộc AI API. | **NO** (Chờ WP-12 Discovery) |
| **OD-LEG-02** | **Property Collection UX: Quick Filter Chips & Column Customization** | `APPROVED FOR ROADMAP` | Thứ tự ưu tiên: **(1) Quick Filter Chips** (compose với bộ lọc nâng cao, không xóa bộ lọc khác), **(2) Column Customization** (ẩn/hiện cột, đổi thứ tự, khôi phục mặc định, lưu cục bộ, không sửa dữ liệu gốc). | **NO** (Chờ cấp phép riêng) |
| **OD-LEG-03** | **Real CSV Import (`Nguon1712.csv` — 5,594 records)** | `DEFERRED — NO AUTHORIZATION` | Nghiêm cấm import vào `app/backend/data/app.sqlite` hoặc sửa DB người dùng hiện có. Chỉ được thực hiện sau khi hoàn tất đủ 9 cổng kiểm chứng (disposable rehearsal, TQ-01, OD-10A-02, backup/restore, preview) và có phê duyệt riêng của Project Owner. | **NO** |

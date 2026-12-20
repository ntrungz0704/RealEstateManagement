# UNIFIED PRODUCT ROADMAP — REAL ESTATE MANAGEMENT (BROKERAGE OS)

> **Governance Source:** WP-LEGACY-02 (`docs/wp-legacy-02-unified-product-roadmap`) | **Base `main` SHA:** `a59834f6efbd3ad09575c2c2a73812451626f051`
> **Upstream Evidence:** `WP-LEGACY-01` (`research/wp-legacy-01-product-discovery` @ `dafc81b573079d7086b0632757fbea905609300c`)

## 1. Unified Product Principles (Bất biến)
- **Local-first, Free-first, Single-user MVP, Vietnamese-first, Desktop-first (responsive).**
- **Target Architecture:** Modular Monolith — React + TypeScript + Vite + Tailwind + Radix/shadcn + TanStack Table | Node.js + Fastify | SQLite WAL + FTS5 + Drizzle ORM.
- **Non-Goals:** Không marketplace/multi-vendor, không phụ thuộc cloud/paid API bắt buộc, không copy code Python/HTML legacy, không trùng lặp module hiện có.

## 2. Phân biệt trạng thái phê duyệt (Governance Status Taxonomy)
- `COMPLETED` — Đã nghiệm thu & merge vào `main`.
- `IMPLEMENTATION IN REVIEW` — Đã có implementation trên feature branch, **chưa** có quyết định nghiệm thu của Project Owner.
- `APPROVED FOR ROADMAP` — Đã duyệt đưa vào lộ trình sản phẩm; **KHÔNG phải** giấy phép triển khai code.
- `DEFERRED — NO AUTHORIZATION` — Tạm hoãn, nghiêm cấm thực thi cho đến khi có phê duyệt riêng.

---

## 3. Prioritized Product Roadmap

### Priority 1 — WP-11B: Property Viewing & Deal Lifecycle
- **Specification:** `COMPLETED` (PR #7, `main` @ `a59834f6efbd3ad09575c2c2a73812451626f051`).
- **Phase 1 — Database & Migrations:** `IMPLEMENTATION IN REVIEW` (`feat/wp-11b-phase-1-database` @ `e7025304f3362c85df80c931f8a4802792e7f430`, verdict `PASS WITH LIMITATIONS`; bảo toàn nguyên vẹn, **chưa** tự suy diễn là đã được nghiệm thu).
- **Phase 2 (Backend Services & APIs), Phase 3 (Frontend UX), Phase 4 (Verification, Backup/Restore & Browser QA):** `PENDING AUTHORIZATION` (chỉ bắt đầu khi có phê duyệt riêng từng phase).

### Priority 2 — WP-11C: Commission & Financial Management
- **Status:** `APPROVED FOR ROADMAP` (sau khi hoàn tất WP-11B; **chưa** cấp phép triển khai).
- **Mandatory Financial Guardrails (kế thừa WP-11A/WP-11B):**
  - Tách bạch: Expected Commission ≠ Earned Commission ≠ Receivable ≠ Received Commission ≠ Actual Cashflow.
  - Hỗ trợ nhiều `commission_receipts`, liên kết idempotent với `financial_transactions` (`UNIQUE commission_receipt_id`) chống double-counting.
  - Tiền đặt cọc (`deposit_amount_vnd`) chỉ tham chiếu, không tính vào cashflow cá nhân.
  - Số nguyên VND (`INTEGER`) + công thức `Math.round((agreed_price_vnd * rate_bps) / 10000)` có kiểm tra safe-integer và boundary tests.
  - Không quản lý công nợ ngoài hoa hồng trong MVP.

### Priority 3 — Property Collection UX Enhancement (`OD-LEG-02`)
- **Status:** `APPROVED FOR ROADMAP` (**chưa** cấp phép triển khai).
- **Thứ tự ưu tiên triển khai:**
  1. **Quick Filter Chips** (ưu tiên 1): Các bộ lọc thường dùng (mới cập nhật, đang hoạt động, đã xác minh, loại BĐS, khoảng giá, khu vực); phải kết hợp (compose) với bộ lọc nâng cao hiện tại, không âm thầm xóa bộ lọc khác, hiển thị rõ trạng thái đang lọc, chỉ dùng giá trị hợp lệ theo domain schema.
  2. **Column Customization** (ưu tiên 2): Ẩn/hiện cột bảng Kho BĐS, đổi thứ tự cột, khôi phục mặc định, lưu cục bộ (`localStorage`); ẩn cột tuyệt đối không xóa/sửa dữ liệu gốc.

### Priority 4 — WP-12: Listing Drafts & Content Generation (`OD-LEG-01`)
- **Status:** `APPROVED FOR ROADMAP` (Planning entry only — **chưa** phải implementation specification, **chưa** cấp phép triển khai).
- **Expected capabilities:** Tạo mô tả ngắn/chi tiết cho Facebook, Zalo, website BĐS từ dữ liệu Property hiện có; cho phép sửa thủ công trước khi copy/đăng; lưu, sửa, quản lý bản nháp; đánh giá version history nếu cần. Local-first, free-first, không copy code cũ, không tự động đăng bài ra nền tảng ngoài trong scope ban đầu, không bắt buộc AI API.
- **Unresolved Product Questions (chờ Discovery riêng cho WP-12):**
  1. Các kênh đăng bài được hỗ trợ chính thức?
  2. Bộ template nội dung chuẩn cho từng kênh?
  3. Quyền sở hữu & cách tổ chức/phân loại bản nháp?
  4. Một Property có thể có nhiều bản nháp song song không?
  5. Có cần lịch sử phiên bản (draft versions) trong MVP không?
  6. Sinh nội dung bằng template thuần, có hỗ trợ AI, hay cả hai?
  7. Có đính kèm hình ảnh/media trong bản nháp MVP không?
  8. Luồng Copy / Export (plain text, Markdown, Zalo/FB format)?
  9. Xác nhận đăng bài trực tiếp ra nền tảng ngoài nằm ngoài phạm vi MVP?

### Priority 5 — Real Data Import: `Nguon1712.csv` (5,594 records) (`OD-LEG-03`)
- **Status:** `DEFERRED — NO AUTHORIZATION` (Gated Operational Task).
- **Target:** `E:/RealEstateManagement old/Nguon1712.csv` → `E:/RealEstateManagement/app/backend/data/app.sqlite`.
- **9 Điều kiện cổng bắt buộc trước khi Project Owner cấp phép riêng:**
  1. Source file validation.
  2. Full 29-column mapping review.
  3. Disposable database import rehearsal.
  4. TQ-01 duplicate handling verification.
  5. `OD-10A-02` existing `(source_id, source_code)` skip behavior verification.
  6. Báo cáo chính xác số lượng imported / skipped / invalid / duplicate.
  7. Resume & idempotency verification.
  8. Backup & Restore verification.
  9. Final import preview & explicit Project Owner approval.

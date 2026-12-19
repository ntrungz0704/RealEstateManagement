# WP-11A — DATA MODEL & ARCHITECTURE RECOMMENDATION

## 1. Nguyên tắc thiết kế dữ liệu
- **Monetary Precision:** Lưu toàn bộ số tiền bằng **INTEGER** (`*_vnd`, đơn vị đồng VND) và tỷ lệ hoa hồng bằng **INTEGER basis points** (`rate_bps`, ví dụ `1% = 100 bps`, `1.5% = 150 bps`). Tuyệt đối tránh floating-point arithmetic (`REAL`/`FLOAT`) cho tiền tệ.
- **Currency Extensibility:** Mặc định `currency = 'VND'`, giữ cột `currency TEXT NOT NULL DEFAULT 'VND'` trên các bảng tài chính để mở rộng sau này nếu cần.
- **Date/Time:** Mốc nghiệp vụ ngày dùng ISO date (`YYYY-MM-DD`); mốc sự kiện dùng ISO-8601 UTC timestamp (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **Soft Delete & Auditability:** Các thực thể nghiệp vụ chính (`deals`, `commission_agreements`, `financial_transactions`, `property_viewings`, `customer_requirements`) dùng `deleted_at` (soft delete) để bảo toàn lịch sử kiểm toán và không làm gãy khóa ngoại.
- **Backup/Restore Compatibility:** Toàn bộ bảng mới nằm trong cùng SQLite database (`app.sqlite`), tự động được bảo vệ bởi WP-03/WP-09 Backup & Restore.

## 2. Bảng đối chiếu Entity đề xuất (KHÔNG tạo migration trong WP-11A)

| Entity | Purpose | Existing support | Proposed fields | Relationships | MVP / Future |
|---|---|---|---|---|---|
| `customer_requirements` | Lưu nhiều nhu cầu mua/thuê có cấu trúc cho 1 khách | Chưa (mới có 1 bộ cột trên `customers`) | `id`, `customer_id`, `transaction_type`, `status`, `budget_min_vnd`, `budget_max_vnd`, `preferred_areas_json`, `property_type_codes_json`, `area_min_sqm`, `area_max_sqm`, `min_frontage_m`, `min_floors`, `purpose`, `expected_timeframe`, `priority`, `financial_readiness`, `notes`, `deleted_at` | `N:1` → `customers` | MVP Important |
| `property_viewings` | Ghi nhận kết quả từng lượt dẫn khách đi xem 1 BĐS | Chưa (mới có `viewing_appointments`) | `id`, `customer_id`, `property_id`, `appointment_id` (nullable), `deal_id` (nullable, `SD-11A-01`), `viewed_at`, `guide_name`, `outcome`, `interest_level`, `offered_price_vnd`, `customer_feedback`, `rejection_reason`, `next_action_note`, `deleted_at` | `N:1` → `customers`, `properties`, `viewing_appointments` (nullable), `deals` (nullable) | MVP Critical |
| `deals` | Quản lý thương vụ đàm phán → cọc → công chứng → hoàn tất/hủy | Chưa | `id`, `code` (`DEAL-*`), `property_id`, `primary_customer_id`, `co_buyer_notes` (`OD-11A-02`), `transaction_type`, `status` (bắt đầu từ `NEGOTIATING`, `OD-11A-01`), `asking_price_vnd`, `agreed_price_vnd`, `deposit_amount_vnd`, `opened_at`, `deposit_date`, `contract_date`, `completed_at`, `closed_at`, `failure_reason`, `notes`, `deleted_at` | `N:1` → `properties`, `customers` | MVP Critical |
| `commission_agreements` | Thỏa thuận hoa hồng gắn với 1 Deal | Chưa | `id`, `deal_id`, `basis`, `rate_bps`, `fixed_amount_vnd`, `gross_expected_vnd`, `split_out_vnd`, `net_expected_vnd`, `adjustment_vnd`, `status` (`EXPECTED`/`EARNED`/`PARTIAL`/`PAID`/`CANCELLED`), `agreement_date`, `expected_payment_date`, `earned_at`, `notes`, `deleted_at` | `N:1` → `deals` | MVP Critical |
| `commission_receipts` | Lịch sử các đợt thực nhận hoa hồng | Chưa | `id`, `agreement_id`, `received_date`, `amount_vnd`, `payment_method`, `reference_no`, `notes`, `deleted_at` | `N:1` → `commission_agreements` | MVP Critical |
| `financial_transactions` | Sổ thu chi & dòng tiền môi giới cá nhân | Chưa | `id`, `transaction_date`, `direction`, `category_code`, `amount_vnd`, `currency`, `deal_id`, `property_id`, `customer_id`, `commission_receipt_id`, `payment_method`, `reconciliation_status`, `notes`, `deleted_at` | Optional FK → `deals`, `properties`, `customers`, `commission_receipts` | MVP Important |
| `expense_categories` | Danh mục chi phí chuẩn hóa | Chưa | `code` (PK), `display_name`, `direction`, `is_system`, `sort_order`, `is_active` | Referenced by `financial_transactions` | MVP Important |

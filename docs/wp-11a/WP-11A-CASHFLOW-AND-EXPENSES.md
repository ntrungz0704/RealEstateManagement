# WP-11A — CASHFLOW & EXPENSE MANAGEMENT

## 1. Phạm vi (Personal Brokerage Cashflow — Không phải Kế toán doanh nghiệp)
Theo dõi dòng tiền thực tế vào/ra từ hoạt động môi giới cá nhân. Không tạo hệ thống tài khoản kế toán kép, không kết nối ngân hàng, không tự động hóa thanh toán.

## 2. Phân loại giao dịch tiền (`financial_transactions`)
- **Inflows (`INFLOW`):**
  - `COMMISSION`: Hoa hồng thực nhận (liên kết `commission_receipt_id` & `deal_id`).
  - `OTHER_INCOME`: Khoản thu khác liên quan môi giới (phí hỗ trợ thủ tục, thưởng nóng độc lập).
- **Outflows (`OUTFLOW`):**
  - `ADS_MARKETING`: Quảng cáo, đăng tin, chạy ads.
  - `TRAVEL_FUEL`: Xăng xe, đi lại khảo sát/dẫn khách.
  - `PHONE_DATA`: Điện thoại, sim, cước liên lạc.
  - `CLIENT_HOSPITALITY`: Tiếp khách, cà phê dẫn khách.
  - `SOURCING_VERIFICATION`: Chi phí xác minh nguồn hàng, trích lục, đo đạc.
  - `OTHER_EXPENSE`: Khoản chi khác.

## 3. Phân biệt khái niệm tài chính
- **Cash Received (Tiền thực nhận):** Tổng `INFLOW` trong kỳ (`SUM(amount_vnd)` với `direction = 'INFLOW'`).
- **Expense (Chi phí thực chi):** Tổng `OUTFLOW` trong kỳ (`SUM(amount_vnd)` với `direction = 'OUTFLOW'`).
- **Receivable (Phải thu):** Tổng `Outstanding Commission` của các thỏa thuận đã `EARNED` nhưng chưa thu đủ.
- **Net Cashflow (Dòng tiền ròng):** `Cash Inflows - Cash Outflows` (tính theo ngày thực thu/thực chi `transaction_date`).
- **Deal Net Profit (Lợi nhuận thực tế theo thương vụ):** `Received Commission (của Deal) - Direct Expenses (gắn với Deal đó)`. **Không** tính lợi nhuận bằng Hoa hồng dự kiến trừ Chi phí.

## 4. Trường dữ liệu đề xuất
- `id`, `transaction_date` (ISO `YYYY-MM-DD`), `amount_vnd` (INTEGER > 0), `currency` (mặc định `'VND'`), `direction` (`INFLOW` | `OUTFLOW`), `category_code`, `deal_id` (nullable), `property_id` (nullable), `customer_id` (nullable), `commission_receipt_id` (nullable), `payment_method` (`CASH` | `BANK_TRANSFER` | `OTHER`), `reconciliation_status` (`UNRECONCILED` | `CONFIRMED`), `reference_note`, `notes`, `created_at`, `updated_at`, `deleted_at`.
- **Ràng buộc nhất quán (`OD-11A-05`):** Nếu cả `deal_id` và `property_id` cùng được truyền, backend bắt buộc xác minh `deal.property_id === property_id` (trả lỗi `400` nếu lệch); nếu chỉ truyền `deal_id`, cho phép suy ra `property_id` từ Deal tương ứng. Tiền đặt cọc không được ghi vào bảng này (`OD-11A-04`); công nợ ngoài hoa hồng nằm ngoài MVP (`OD-11A-06`).

# WP-11A — CUSTOMER, REQUIREMENT, APPOINTMENT & PROPERTY VIEWING

## 1. Phân tách Customer Profile vs Customer Requirement
Hiện tại `customers` chỉ chứa 1 bộ tiêu chí cố định. Để hỗ trợ 1 khách có nhiều nhu cầu và truy vấn/matching chính xác, cần tách:
- **Customer Profile (`customers`):** Định danh, SĐT (Policy B), email, nguồn khách, giai đoạn CRM, ghi chú chung.
- **Customer Requirement (`customer_requirements`):**
  - `transaction_type` (`SALE` | `RENT`), `status` (`ACTIVE` | `PAUSED` | `FULFILLED` | `CLOSED`).
  - `budget_min_vnd`, `budget_max_vnd` (integer VND).
  - `preferred_areas_json` (quận/huyện/phường), `property_type_codes_json`.
  - `area_min_sqm`, `area_max_sqm`, `min_frontage_m`, `min_floors`.
  - `purpose` (Ở / Đầu tư / Cho thuê / Kinh doanh), `expected_timeframe`, `priority` (`HIGH` | `MEDIUM` | `LOW`), `financial_readiness` (Tiền mặt / Vay ngân hàng / Chưa rõ).
  - **Lịch sử thay đổi nhu cầu:** Ghi nhận snapshot hoặc log thay đổi (`requirement_history`) hoặc tạo bản ghi yêu cầu mới khi nhu cầu đổi hướng hoàn toàn, không nhồi vào trường `notes` dạng text.

## 2. Phân tách Appointment vs Property Viewing
- **Appointment (`viewing_appointments` — đã có ở WP-05):** Là **sự kiện lịch hẹn** trên lịch làm việc (thời gian, địa điểm gặp, người liên hệ, mục đích, trạng thái `SCHEDULED`/`COMPLETED`/`CANCELLED`/`NO_SHOW`, nhắc việc).
- **Property Viewing (`property_viewings` — đề xuất mới):** Là **kết quả thực tế của từng lượt xem 1 BĐS cụ thể**:
  - Liên kết: `customer_id` (NOT NULL), `property_id` (NOT NULL), `appointment_id` (nullable — hỗ trợ ghi nhận dẫn khách đột xuất không có lịch hẹn trước, hoặc 1 appointment dẫn xem 2–3 căn liên tiếp), `deal_id` (nullable — cho phép liên kết lượt xem với Deal khi phù hợp, không bắt buộc mọi lượt xem phải thuộc Deal; theo `SD-11A-01`).
  - `viewed_at`, `guide_name` (mặc định bản thân môi giới hoặc đầu chủ hỗ trợ).
  - `outcome` (`INTERESTED` | `CONSIDERING` | `NOT_SUITABLE` | `OFFERED` | `NO_SHOW`).
  - `interest_level` (1..5), `offered_price_vnd` (giá khách trả/đề xuất, integer VND).
  - `customer_feedback`, `rejection_reason`, `next_action_note`.
- **Quan hệ với `customer_property_links`:** Khi tạo `PropertyViewing`, tự động cập nhật trạng thái liên kết khách–BĐS tương ứng mà không cần nhập liệu 2 lần.

# 08 — BUSINESS RULES & VALIDATION

| Rule ID | Nội dung quy tắc | Phân loại | Nguồn / Phụ thuộc |
|---|---|---|---|
| `BR-11B-01` | Deal luôn khởi tạo ở trạng thái `NEGOTIATING`; không có `LEAD` hoặc `QUALIFIED`. | **Confirmed** | `OD-11A-01`, `SD-11A-02` |
| `BR-11B-02` | Deal dùng 1 `primary_customer_id` + `co_buyer_notes`; không có bảng `deal_customers`. | **Confirmed** | `OD-11A-02` |
| `BR-11B-03` | `deposit_amount_vnd` và `deposit_date` chỉ là tham chiếu trên `deals`, không tạo dòng tiền. | **Confirmed** | `OD-11A-04` |
| `BR-11B-04` | `property_viewings.deal_id` nullable; không bắt buộc mọi lượt xem phải thuộc Deal. | **Confirmed** | `SD-11A-01` |
| `BR-11B-05` | Chuyển trạng thái Deal **không tự động** thay đổi `properties.availability_status`. | **Confirmed** | WP-11A Domain Principles |
| `BR-11B-06` | Mọi giá trị tiền (`asking_price_vnd`, `agreed_price_vnd`, `deposit_amount_vnd`, `offered_price_vnd`) phải là số nguyên không âm (`INTEGER >= 0`). | **Confirmed** | WP-11A Monetary Precision |
| `BR-11B-07` | Nếu `property_viewings.deal_id` khác null, bắt buộc `deal.property_id === viewing.property_id` và `deal.primary_customer_id === viewing.customer_id`. Nếu `appointment_id` khác null, bắt buộc khớp `property_id` và `customer_id`. | **Confirmed** | `OD-11B-01`, `SD-11A-01` |
| `BR-11B-08` | `property_viewings` chỉ ghi nhận lượt xem thực tế (`INTERESTED`/`CONSIDERING`/`OFFERED`/`NOT_SUITABLE`); `NO_SHOW` và `CANCELLED` thuộc `viewing_appointments`, không tạo `property_viewings`. | **Confirmed** | `OD-11B-02` |
| `BR-11B-09` | Chuyển Deal sang `CANCELLED` hoặc `LOST` bắt buộc có `failure_reason` có cấu trúc (hỗ trợ `OTHER` + `failure_note`), lưu vào `deal_history`. | **Confirmed** | `OD-11B-03` |
| `BR-11B-10` | Cho phép Reopen Deal từ `LOST`/`CANCELLED` về `NEGOTIATING` (bắt buộc lý do, ghi event mới, không sửa history/financial cũ); cấm Reopen `COMPLETED`. | **Confirmed** | `OD-11B-04` |
| `BR-11B-11` | Cho phép nhiều Deal `ACTIVE` (`NEGOTIATING`, `DEPOSIT`, `CONTRACTED`) cùng Property, cùng Customer, hoặc cùng cặp `(Property, Customer)` kèm cảnh báo không chặn. | **Confirmed** | `OD-11B-05` |
| `BR-11B-12` | `deals.property_id` và `deals.primary_customer_id` bất biến (immutable) sau khi tạo Deal; backend từ chối mọi yêu cầu sửa đổi. | **Confirmed** | `OD-11B-06` |
| `BR-11B-13` | Không tự động đổi `properties.availability_status` khi Deal đạt `DEPOSIT`/`COMPLETED`; chỉ gợi ý thao tác riêng có xác nhận. | **Confirmed** | `OD-11B-07` |
| `BR-11B-14` | Không cần optimistic locking `version` trong MVP, nhưng backend bắt buộc đọc lại trạng thái hiện tại trong `withDbTransaction` trước mỗi transition và có bảo vệ chống double-submit. | **Confirmed** | `OD-11B-08` |
| `BR-11B-15` | Không tự ý tính/hiển thị KPI `Earned Commission`, `Deal Conversion`, `Viewing Conversion`, `Pipeline Value`. | **Confirmed** | `SD-11A-04` |

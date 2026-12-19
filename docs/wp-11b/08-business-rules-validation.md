# 08 — BUSINESS RULES & VALIDATION

| Rule ID | Nội dung quy tắc | Phân loại | Nguồn / Phụ thuộc |
|---|---|---|---|
| `BR-11B-01` | Deal luôn khởi tạo ở trạng thái `NEGOTIATING`; không có `LEAD` hoặc `QUALIFIED`. | **Confirmed** | `OD-11A-01`, `SD-11A-02` |
| `BR-11B-02` | Deal dùng 1 `primary_customer_id` + `co_buyer_notes`; không có bảng `deal_customers`. | **Confirmed** | `OD-11A-02` |
| `BR-11B-03` | `deposit_amount_vnd` và `deposit_date` chỉ là tham chiếu trên `deals`, không tạo dòng tiền. | **Confirmed** | `OD-11A-04` |
| `BR-11B-04` | `property_viewings.deal_id` nullable; không bắt buộc mọi lượt xem phải thuộc Deal. | **Confirmed** | `SD-11A-01` |
| `BR-11B-05` | Chuyển trạng thái Deal **không tự động** thay đổi `properties.availability_status`. | **Confirmed** | WP-11A Domain Principles |
| `BR-11B-06` | Mọi giá trị tiền (`asking_price_vnd`, `agreed_price_vnd`, `deposit_amount_vnd`, `offered_price_vnd`) phải là số nguyên không âm (`INTEGER >= 0`). | **Confirmed** | WP-11A Monetary Precision |
| `BR-11B-07` | Nếu `property_viewings.deal_id` khác null, bắt buộc `deal.property_id === viewing.property_id` và `deal.primary_customer_id === viewing.customer_id`. | **Proposed** | Nhất quán dữ liệu |
| `BR-11B-08` | Chuyển Deal sang `CANCELLED` hoặc `LOST` bắt buộc nhập `failure_reason` (không rỗng). | **Proposed** | `OD-11B-03` |
| `BR-11B-09` | Không cho phép thay đổi `property_id` hoặc `primary_customer_id` sau khi Deal đã tạo (muốn đổi phải đóng Deal cũ và tạo Deal mới). | **Proposed** | `OD-11B-06` |
| `BR-11B-10` | Cho phép nhiều Deal đang hoạt động trên cùng 1 Property (nhiều khách cùng thương lượng) hoặc cùng 1 Customer (khách đàm phán nhiều căn). | **Proposed** | `OD-11B-05` |
| `BR-11B-11` | Không tự ý tính/hiển thị KPI `Earned Commission`, `Deal Conversion`, `Viewing Conversion`, `Pipeline Value`. | **Confirmed** | `SD-11A-04` |

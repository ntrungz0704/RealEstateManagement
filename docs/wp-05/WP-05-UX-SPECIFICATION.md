# WP-05 — ĐẶC TẢ UX & GIAO DIỆN

## 1. Cấu trúc trong `/customers`
- **Customer Detail (Tabs):**
  1. `Tổng quan` (Overview + Pipeline)
  2. `BĐS quan tâm` (Linked Properties)
  3. `Lịch sử tương tác` (Interactions: lọc theo loại, thêm/sửa/xóa nhanh)
  4. `Lịch hẹn xem nhà` (Appointments: tạo, dời lịch, hoàn thành/hủy)
  5. `Công việc & Nhắc việc` (Tasks: tạo, đánh dấu hoàn thành/mở lại)
- **Tổng quan nhắc việc hằng ngày (trong `/customers`):**
  - Hiển thị khối **Lịch hẹn sắp tới**, **Việc quá hạn**, **Việc hôm nay** mà không thêm KPI Dashboard.
- **Hiển thị dữ liệu đã xóa:** Nếu khách hàng hoặc BĐS liên kết đã bị soft-delete, hiển thị badge `Đã xóa` tương tự WP-04.
- **Trạng thái UI:** Đầy đủ loading, empty, error, success feedback và xác nhận trước khi xóa.

# WP-05 — ĐẶC TẢ UX & GIAO DIỆN

## 1. Cấu trúc trong `/customers`
- **Customer Detail (Tabs):**
  1. `Tổng quan` (Overview + Pipeline)
  2. `BĐS quan tâm` (Linked Properties)
  3. `Lịch sử tương tác` (Interactions: lọc theo loại, thêm/sửa, **xóa vĩnh viễn với hộp thoại xác nhận**)
  4. `Lịch hẹn xem nhà` (Appointments: tạo, dời lịch, cập nhật 4 trạng thái: `Đã lên lịch`, `Đã hoàn thành`, `Đã hủy`, `Khách không đến (NO_SHOW)`)
  5. `Công việc & Nhắc việc` (Tasks: tạo bắt buộc chọn khách hàng, BĐS tùy chọn; đánh dấu hoàn thành/mở lại)
- **Tổng quan nhắc việc hằng ngày (trong `/customers`):**
  - Hiển thị khối **Lịch hẹn sắp tới**, **Việc quá hạn**, **Việc hôm nay** mà không thêm KPI Dashboard.
- **Không tự động tạo Interaction:** Hoàn thành lịch hẹn hoặc công việc chỉ cập nhật trạng thái của bản ghi đó.
- **Hiển thị dữ liệu đã xóa:** Nếu khách hàng hoặc BĐS liên kết đã bị soft-delete, hiển thị badge `Đã xóa` tương tự WP-04.

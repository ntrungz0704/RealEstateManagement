# WP-06 — ĐẶC TẢ UX/UI DASHBOARD (`/`)

## 1. Bố cục chuẩn (`PageContainer` + `PageHeader`)
- **Header:** `Tổng quan` + mô tả ngày hiện tại theo `vi-VN` + nút thao tác nhanh (`+ Thêm BĐS` → `/properties`, `+ Thêm khách hàng` → `/customers`, `Nhập Excel/CSV` → `/import`).
- **Hàng 1 (4 KPI Cards):** `BĐS đang quản lý` (click → `/properties`), `Khách hàng` (click → `/customers`), `Lịch hẹn hôm nay`, `Việc quá hạn`.
- **Hàng 2 (2 cột trên desktop `lg:grid-cols-2`, 1 cột trên tablet/mobile):**
  - Trái: **Lịch hẹn sắp tới** (tối đa 5 mục, hiển thị giờ, tên khách, mã BĐS, badge `Đã xóa` nếu có).
  - Phải: **Công việc cần xử lý** (quá hạn & hôm nay, tối đa 5 mục, badge ưu tiên).
- **Hàng 3:** **Phân bổ nguồn hàng** (theo `availabilityStatus`) & **Tương tác gần đây** (tối đa 5 mục).
- **Trạng thái:** Loading skeleton, Empty state có hướng dẫn hành động, Error state kèm nút `Thử lại`.

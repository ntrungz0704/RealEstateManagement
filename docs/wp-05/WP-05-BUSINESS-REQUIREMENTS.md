# WP-05 — YÊU CẦU NGHIỆP VỤ (BUSINESS REQUIREMENTS)

## 1. Customer Interactions (`customer_interactions`)
- **Enum `type` (bắt buộc):** `PHONE_CALL` | `MESSAGE` | `MEETING` | `NOTE` | `OTHER`.
- **Liên kết:** `customerId` bắt buộc (chỉ tạo cho khách hàng đang hoạt động `deleted_at IS NULL`); `propertyId` tùy chọn (chỉ liên kết BĐS đang hoạt động khi tạo mới).
- **Nội dung:** `content` bắt buộc (1–5.000 ký tự); `occurredAt` (ISO-8601, mặc định thời điểm hiện tại, cho phép nhập lịch sử quá khứ).
- **Chỉnh sửa & Xóa (`OD-05-01`):** Cho phép `PATCH` (`type`, `content`, `occurredAt`, `propertyId`) và `DELETE` **hard-delete** (xóa vĩnh viễn bản ghi tương tác; UI bắt buộc xác nhận trước khi xóa). Khi khách hàng hoặc BĐS bị soft-delete sau này, bản ghi tương tác lịch sử vẫn được giữ nguyên (không cascade delete).

## 2. Viewing Appointments (`viewing_appointments`)
- **Liên kết:** `customerId` bắt buộc, `propertyId` bắt buộc (cả hai phải đang hoạt động khi tạo mới).
- **Trạng thái (`OD-05-02`):** `SCHEDULED` (mặc định) | `COMPLETED` | `CANCELLED` | `NO_SHOW`.
  - `NO_SHOW`: khách không đến theo lịch hẹn.
  - `CANCELLED`: lịch hẹn bị hủy chủ động.
- **Thời gian & Dời lịch:** `scheduledAt` (ISO-8601, hiển thị theo giờ địa phương `Asia/Ho_Chi_Minh`). Dời lịch cập nhật `scheduledAt` trên bản ghi hiện tại.
- **Chuyển trạng thái:** `SCHEDULED` → `COMPLETED` | `CANCELLED` | `NO_SHOW`; cho phép mở lại `SCHEDULED` nếu cần điều chỉnh. Hoàn thành lịch hẹn **không** tự động tạo `customer_interactions` (`OD-05-04`).

## 3. CRM Tasks & Reminders (`crm_tasks`)
- **Liên kết (`OD-05-03`):** `customerId` **bắt buộc** (phải thuộc về một khách hàng đang hoạt động khi tạo/cập nhật); `propertyId` tùy chọn. Khi khách hàng hoặc BĐS bị soft-delete sau này, task lịch sử vẫn được giữ nguyên.
- **Nhắc việc nội bộ (In-App):** Hiển thị việc quá hạn (`dueAt < now` & `status = 'OPEN'`), việc hôm nay, việc sắp tới, và việc chưa đặt hạn (`dueAt IS NULL`).
- **Trường dữ liệu:** `title` (bắt buộc, 1–200 ký tự), `description` (tùy chọn, tối đa 5.000 ký tự), `dueAt` (tùy chọn ISO-8601), `status` (`OPEN` | `DONE`, mặc định `OPEN`), `priority` (`LOW` | `MEDIUM` | `HIGH`, mặc định `MEDIUM`), `completedAt` (tự động gán khi `DONE`, xóa về `NULL` khi mở lại `OPEN`). Hoàn thành task **không** tự động tạo `customer_interactions` (`OD-05-04`).

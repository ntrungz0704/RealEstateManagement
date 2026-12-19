# WP-05 — YÊU CẦU NGHIỆP VỤ (BUSINESS REQUIREMENTS)

## 1. Customer Interactions (`customer_interactions`)
- **Enum `type` (bắt buộc):** `PHONE_CALL` | `MESSAGE` | `MEETING` | `NOTE` | `OTHER`.
- **Liên kết:** `customerId` bắt buộc (chỉ tạo cho khách hàng đang hoạt động `deleted_at IS NULL`); `propertyId` tùy chọn (chỉ liên kết BĐS đang hoạt động khi tạo mới).
- **Nội dung:** `content` bắt buộc (1–5.000 ký tự); `occurredAt` (ISO-8601, mặc định thời điểm hiện tại, cho phép nhập lịch sử quá khứ).
- **Chỉnh sửa & Xóa:** Cho phép `PATCH` (`type`, `content`, `occurredAt`, `propertyId`) và `DELETE` (hard-delete hoặc soft-delete — xem `WP-05-OPEN-DECISIONS.md`).
- **Hiển thị:** Sắp xếp theo thời gian `occurredAt DESC, id ASC`, lọc theo `type` và khoảng ngày. Khi khách hàng hoặc BĐS bị soft-delete sau này, bản ghi lịch sử vẫn được giữ nguyên.

## 2. Viewing Appointments (`viewing_appointments`)
- **Liên kết:** `customerId` bắt buộc, `propertyId` bắt buộc (cả hai phải đang hoạt động khi tạo mới).
- **Trạng thái (`status`):** `SCHEDULED` (mặc định) | `COMPLETED` | `CANCELLED` (đánh giá `NO_SHOW` tại `WP-05-OPEN-DECISIONS.md`).
- **Thời gian:** `scheduledAt` (ISO-8601, hiển thị theo giờ địa phương Việt Nam `Asia/Ho_Chi_Minh`). Cho phép dời lịch (`PATCH scheduledAt`) trên cùng bản ghi.
- **Quy tắc chuyển trạng thái:** Cho phép `SCHEDULED` → `COMPLETED` / `CANCELLED`, và cho phép mở lại/dời lịch theo quyết định của PO.

## 3. CRM Tasks & Reminders (`crm_tasks`)
- **Nhắc việc nội bộ (In-App):** Hiển thị danh sách việc quá hạn (`dueAt < now` và `status = 'OPEN'`), việc hôm nay, việc sắp tới, và việc chưa đặt hạn (`dueAt IS NULL`).
- **Trường dữ liệu:** `title` (bắt buộc, 1–200 ký tự), `description` (tùy chọn, tối đa 5.000 ký tự), `customerId` (tùy chọn hoặc bắt buộc — xem `WP-05-OPEN-DECISIONS.md`), `propertyId` (tùy chọn), `dueAt` (tùy chọn ISO-8601), `status` (`OPEN` | `DONE`, mặc định `OPEN`), `priority` (`LOW` | `MEDIUM` | `HIGH`, mặc định `MEDIUM`), `completedAt` (ISO-8601, tự động gán khi `DONE`, xóa về `NULL` khi mở lại `OPEN`).

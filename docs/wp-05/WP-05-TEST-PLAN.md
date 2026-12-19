# WP-05 — KẾ HOẠCH KIỂM THỬ (TEST PLAN)

## 1. Backend (`app/backend`)
- Migration idempotency (`applyFollowUpMigrations` trên DB mới & DB đã có dữ liệu WP-04).
- Auth `401` trên toàn bộ route `/api/v1/customers/:id/interactions`, `/api/v1/appointments`, `/api/v1/tasks`.
- Validation `400` cho enum, ISO datetime, chuỗi rỗng, body PATCH rỗng.
- Referential integrity: chặn tạo mới với customer/property đã soft-delete (`404`); bảo toàn bản ghi lịch sử khi customer/property bị soft-delete sau đó.
- Lọc `overdueOnly`, `dueTodayOnly`, `status`, `priority`, `from`/`to`.

## 2. Frontend (`app/frontend`)
- Render các tab trong Customer Detail (`Lịch sử tương tác`, `Lịch hẹn xem nhà`, `Công việc & Nhắc việc`).
- Tạo/sửa/xóa interaction, appointment, task; cập nhật trạng thái `OPEN` ↔ `DONE`, `SCHEDULED` → `COMPLETED`/`CANCELLED`.
- Loading, empty, error states và badge `Đã xóa`.

## 3. Regression
- Chạy đầy đủ `npm.cmd test --workspace=app/backend`, `npm.cmd test --workspace=app/frontend`, `typecheck`, `lint`, `build`, `git diff --check`.

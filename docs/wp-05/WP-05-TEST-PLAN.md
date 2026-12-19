# WP-05 — KẾ HOẠCH KIỂM THỬ (TEST PLAN)

## 1. Backend (`app/backend`)
- Migration idempotency (`applyFollowUpMigrations` trên DB mới & DB đã có dữ liệu WP-04).
- Auth `401` trên toàn bộ route `/api/v1/customers/:id/interactions`, `/api/v1/appointments`, `/api/v1/tasks`.
- **Interactions (`OD-05-01`):** `DELETE` xóa vĩnh viễn khỏi DB; soft-delete customer/property giữ nguyên lịch sử.
- **Appointments (`OD-05-02`):** Kiểm thử đủ 4 trạng thái `SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`; từ chối trạng thái ngoài enum (`400`); dời lịch giữ nguyên bản ghi.
- **Tasks (`OD-05-03`):** Từ chối thiếu `customerId` (`400`); chấp nhận `propertyId: null`; từ chối `customerId` đã soft-delete (`404`); giữ nguyên task lịch sử khi customer bị soft-delete sau đó.
- **Cross-domain (`OD-05-04`):** Hoàn thành appointment hoặc task **không** tạo bản ghi trong `customer_interactions`.

## 2. Frontend (`app/frontend`)
- Render các tab trong Customer Detail; xác nhận trước khi xóa interaction; hiển thị đủ 4 trạng thái appointment (`NO_SHOW`); form tạo task bắt buộc chọn khách hàng; badge `Đã xóa`.

## 3. Regression
- Chạy đầy đủ `npm.cmd test --workspace=app/backend`, `npm.cmd test --workspace=app/frontend`, `typecheck`, `lint`, `build`, `git diff --check`.

# WP-05 — TIÊU CHÍ CHẤP NHẬN (ACCEPTANCE CRITERIA)

1. `AC-WP05-01`: Migration `applyFollowUpMigrations` chạy idempotent trên DB mới và DB WP-04 hiện có.
2. `AC-WP05-02`: Toàn bộ API interactions, appointments, tasks yêu cầu `requireAuth` (`401` khi chưa đăng nhập).
3. `AC-WP05-03` (`OD-05-01`): `DELETE /api/v1/customers/:id/interactions/:interactionId` xóa vĩnh viễn bản ghi; UI yêu cầu xác nhận trước khi xóa; soft-delete customer/property không xóa lịch sử tương tác.
4. `AC-WP05-04` (`OD-05-02`): `viewing_appointments` hỗ trợ đủ 4 trạng thái `SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW` và từ chối trạng thái không hợp lệ (`400`).
5. `AC-WP05-05` (`OD-05-03`): `crm_tasks` bắt buộc `customerId` (`NOT NULL`), từ chối thiếu `customerId` (`400`) hoặc customer đã soft-delete (`404`), cho phép `propertyId` tùy chọn.
6. `AC-WP05-06` (`OD-05-04`): Hoàn thành appointment hoặc task không tự động tạo `customer_interactions`.
7. `AC-WP05-07`: Đánh dấu task `DONE` tự động gán `completedAt`; mở lại `OPEN` xóa `completedAt` về `NULL`.
8. `AC-WP05-08`: Toàn bộ test backend, frontend, typecheck, lint, build và `git diff --check` đạt `exit code 0`.

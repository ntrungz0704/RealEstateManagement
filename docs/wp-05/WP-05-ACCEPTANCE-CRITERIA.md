# WP-05 — TIÊU CHÍ CHẤP NHẬN (ACCEPTANCE CRITERIA)

1. `AC-WP05-01`: Migration `applyFollowUpMigrations` chạy idempotent trên DB mới và DB WP-04 hiện có.
2. `AC-WP05-02`: Toàn bộ API interactions, appointments, tasks yêu cầu `requireAuth` (`401` khi chưa đăng nhập).
3. `AC-WP05-03`: Không cho phép tạo interaction/appointment/task mới gắn với customer hoặc property đã soft-delete (`404`).
4. `AC-WP05-04`: Lịch sử tương tác, lịch hẹn, công việc vẫn hiển thị đầy đủ khi property liên kết bị soft-delete sau đó (kèm chỉ báo `Đã xóa`).
5. `AC-WP05-05`: Đánh dấu task `DONE` tự động gán `completedAt`; mở lại `OPEN` xóa `completedAt` về `NULL`.
6. `AC-WP05-06`: Toàn bộ test backend, frontend, typecheck, lint, build và `git diff --check` đạt `exit code 0`.

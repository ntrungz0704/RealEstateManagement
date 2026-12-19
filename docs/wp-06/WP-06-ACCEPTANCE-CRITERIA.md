# WP-06 — TIÊU CHÍ CHẤP NHẬN (ACCEPTANCE CRITERIA)

1. `AC-WP06-01`: `GET /api/v1/dashboard/summary` yêu cầu `requireAuth` (`401` khi chưa đăng nhập).
2. `AC-WP06-02`: Các KPI loại trừ hoàn toàn bản ghi `deleted_at IS NOT NULL`.
3. `AC-WP06-03`: `todayAppointments` chỉ tính `status = 'SCHEDULED'` trong ngày hiện tại (`Asia/Ho_Chi_Minh`).
4. `AC-WP06-04`: `overdueTasks` chỉ tính `status = 'OPEN'` và `due_at < now`.
5. `AC-WP06-05`: `/` render `DashboardPage` trong `PageContainer` + `PageHeader`, đầy đủ loading/empty/error states.
6. `AC-WP06-06`: Toàn bộ test backend, frontend, `typecheck`, `lint`, `build`, `git diff --check` đạt `exit code 0`.

# WP-09 — TIÊU CHÍ CHẤP NHẬN (ACCEPTANCE CRITERIA — FINAL)

1. `AC-WP09-01`: Tất cả API `/api/v1/backups*` yêu cầu `requireAuth` (`401`).
2. `AC-WP09-02`: `POST /api/v1/backups` tạo gói backup hợp lệ qua `BackupService.createBackup()` (`201`).
3. `AC-WP09-03`: `GET /api/v1/backups` liệt kê backup trong `DATA_DIR/backups` kèm trạng thái validation (`OD-09-07`), không có `DELETE` (`OD-09-01`).
4. `AC-WP09-04`: `POST /api/v1/backups/:id/restore` xác thực gói backup, tạo safety backup (`OD-09-04`), gọi `prepareRestore()` và trả `restartRequired: true` (`OD-09-03`).
5. `AC-WP09-05`: Export/Import hoạt động an toàn, không ghi đè, không tự Restore (`OD-09-05`).
6. `AC-WP09-06`: `/settings` render `SettingsPage` với đầy đủ các trạng thái UX (kể cả Restart Required & Fail-Closed).
7. `AC-WP09-07`: Toàn bộ backend, frontend, multi-process restore, `typecheck`, `lint`, `build`, `git diff --check` đạt `exit code 0`.
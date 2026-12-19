# WP-09 — PHẠM VI (SCOPE & NON-GOALS — FINAL)

## 1. IN SCOPE
- Trang `/settings` (`SettingsPage`) thay thế `PlaceholderPage`.
- Backend `backup.routes.ts` (`/api/v1/backups*`, yêu cầu `requireAuth`):
  - Liệt kê backup trong `DATA_DIR/backups` kèm metadata & trạng thái hợp lệ.
  - Tạo backup thủ công (`BackupService.createBackup()`).
  - Xác thực backup (`RestoreService.validateBackupPackage()`).
  - Chuẩn bị Restore (`RestoreService.prepareRestore()` kèm automatic safety backup) và trả `restartRequired: true`.
  - Export backup (browser download) và Import backup (upload vào `DATA_DIR/backups` không ghi đè, không tự Restore).
  - Trạng thái recovery (`GET /api/v1/backups/recovery-status`).

## 2. OUT OF SCOPE (NON-GOALS)
- Xóa backup (`OD-09-01`).
- Tự động sao lưu theo lịch / auto-retention (`OD-09-02`).
- Cloud backup (Google Drive, S3), RBAC, multi-user, hoặc cài đặt ngoài Backup/Restore.
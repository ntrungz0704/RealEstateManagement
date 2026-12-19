# WP-09 — ĐẶC TẢ API (API SPECIFICATION — FINAL)

Tất cả endpoint đặt dưới `/api/v1/backups`, yêu cầu `requireAuth` (`401` nếu chưa đăng nhập). **Không có `DELETE /api/v1/backups/:id`** (`OD-09-01`).

1. **`GET /api/v1/backups`**: Liệt kê các gói backup trong `DATA_DIR/backups` kèm `id`, `createdAt`, `schemaVersion`, `generationId`, `kind` (`MANUAL` | `SAFETY`), `validationStatus` (`VALID` | `INVALID` | `INCOMPATIBLE` | `MISSING`).
2. **`POST /api/v1/backups`**: Gọi `BackupService.createBackup()`, trả `201 Created` hoặc `409` nếu đang có lock.
3. **`POST /api/v1/backups/:id/restore`**:
   - Thứ tự bắt buộc: (1) Xác thực `:id` chống path traversal -> (2) Xác thực manifest & integrity (`OD-09-07`) -> (3) Kiểm tra lock/trạng thái hệ thống -> (4) Tạo & xác minh safety backup (`OD-09-04`) -> (5) Gọi `RestoreService.prepareRestore()` -> (6) Trả `200 { prepared: true, restartRequired: true }`.
4. **`GET /api/v1/backups/:id/export`**: Đóng gói & tải xuống gói backup (`.zip`).
5. **`POST /api/v1/backups/import`**: Nhận file upload (`.zip`), giải nén vào thư mục tạm, xác thực manifest/checksum, di chuyển vào `DATA_DIR/backups` với tên mới an toàn (không ghi đè, không tự Restore) (`OD-09-05`).
6. **`GET /api/v1/backups/recovery-status`**: Trả trạng thái `IDLE` | `RESTART_REQUIRED` | `FAILED` (`OD-09-03`, `OD-09-06`).
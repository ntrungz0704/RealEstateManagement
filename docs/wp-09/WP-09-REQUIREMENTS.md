# WP-09 — YÊU CẦU CHỨC NĂNG & PHI CHỨC NĂNG (REQUIREMENTS — FINAL)

## Functional Requirements
- **FR-01 (`/settings` Overview):** Hiển thị tổng quan Backup/Restore, vị trí lưu `DATA_DIR/backups`, cảnh báo dung lượng (`OD-09-02`), Loading/Empty/Error (+ Retry).
- **FR-02 (Manual Backup):** Tạo backup thủ công qua `BackupService.createBackup()`, disable nút khi đang chạy, trả về `201` và refresh danh sách (`OD-09-02`).
- **FR-03 (Backup List & Validation):** Liệt kê backup từ `DATA_DIR/backups`, phân biệt `VALID`, `INVALID`, `INCOMPATIBLE`, `MISSING` (`OD-09-07`).
- **FR-04 (Restore & Restart Lifecycle):** Cảnh báo thay thế toàn bộ dữ liệu -> xác nhận -> xác thực + safety backup (`OD-09-04`) -> `prepareRestore()` -> trả `restartRequired: true` -> UI hướng dẫn khởi động lại (`OD-09-03`).
- **FR-05 (Export / Import):** Export gói backup ra ngoài; Import gói backup từ ngoài vào `DATA_DIR/backups` (không ghi đè, không tự Restore) (`OD-09-05`).

## Non-Functional Requirements
- **NFR-01 (Fail-Closed):** Nếu startup recovery thất bại, chặn toàn bộ API nghiệp vụ và giữ nguyên artifacts (`OD-09-06`).
- **NFR-02 (Windows SQLite Safety):** Tôn trọng vòng đời đóng process để giải phóng handle `@libsql/client` trước khi `recoverPendingRestore()` đổi tên `app.sqlite`.
# WP-09 — QUYẾT ĐỊNH ĐÃ PHÊ DUYỆT (APPROVED PROJECT OWNER DECISIONS)

1. **`OD-09-01` — Backup Deletion:** **APPROVED (`NO DELETE IN MVP`)**. Không triển khai `DELETE /api/v1/backups/:id`, không có nút xóa trên UI, không auto-delete.
2. **`OD-09-02` — Backup Scheduling & Retention:** **APPROVED (`MANUAL BACKUP ONLY`)**. Chỉ sao lưu thủ công; không cron/scheduler; không auto-retention; UI hiển thị vị trí lưu `DATA_DIR/backups` và lưu ý dung lượng tăng theo thời gian.
3. **`OD-09-03` — Restore Restart Lifecycle:** **APPROVED (`BACKEND RETURNS restartRequired`)**. Backend không tự `process.exit(0)` trong handler; gọi `prepareRestore()` -> trả HTTP `200 { prepared: true, restartRequired: true }` -> UI hướng dẫn người dùng khởi động lại ứng dụng -> tiến trình mới chạy `buildApp()` -> `recoverPendingRestore({ applyStagedRestore: true })`.
4. **`OD-09-04` — Automatic Pre-Restore Safety Backup:** **APPROVED (`REQUIRED`)**. `RestoreService.prepareRestore()` tạo safety backup trước khi stage restore; nếu safety backup thất bại thì chặn Restore; không tự động xóa safety backup sau Restore.
5. **`OD-09-05` — Backup Storage & Export/Import:** **APPROVED (`LOCAL STORAGE + EXPORT/IMPORT`)**. Lưu mặc định tại `DATA_DIR/backups`; hỗ trợ Export (tải gói backup về máy qua browser download) và Import (upload gói backup vào `DATA_DIR/backups` với tên mới an toàn, không ghi đè, không tự động Restore).
6. **`OD-09-06` — Startup Recovery Failure:** **APPROVED (`FAIL-CLOSED`)**. Nếu `recoverPendingRestore()` thất bại, không cho phép API nghiệp vụ hoạt động; giữ nguyên staged restore, safety backup và journal để điều tra.
7. **`OD-09-07` — Backup Integrity & Manifest Validation:** **APPROVED (`VALIDATION REQUIRED BEFORE RESTORE`)**. Backend tự xác thực manifest, checksum SHA-256, `schemaVersion` và khả năng đọc của gói backup trước khi cho phép `prepareRestore()`.

## Technical Clarifications (Chờ xác nhận nhẹ nếu cần)
- **`TC-09-01` — Định dạng Export/Import qua Browser:** Đề xuất đóng gói thư mục backup thành file `.zip` khi Export và giải nén/xác thực khi Import (vì browser không truy cập trực tiếp thư mục local tùy ý).
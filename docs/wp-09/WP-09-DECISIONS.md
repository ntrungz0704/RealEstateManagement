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


## Remediation & Final Acceptance

- **`OD-09-08` — Case C & Staging Timeline Remediation:** Project Owner phê duyệt remediation bổ sung để xử lý Case C (bảo toàn Safety Backup và dữ liệu hiện tại khi Restore staging thất bại) và xác minh timeline thực thi staging.
- **`OD-09-08R` — Real Filesystem Staging Failure Proof:** Kiểm chứng lỗi staging filesystem thực tế (`fsPromises.copyFile` ném `ENOSPC` sau khi copy `database.sqlite` vào `.restore-db-staging-*`), xác minh Safety Backup còn nguyên và vượt qua `validateBackupPackage()`, bản ghi SQLite đại diện (`OD0908R_CURRENT_DB`) và SHA-256 của file media đại diện giữ nguyên (không tuyên bố byte-for-byte equality cho toàn bộ database/media). Được nghiệm thu tại HEAD `4e9c48951ebded5fd801df524c45914e3d9f16e3`.
- **Final Acceptance:**
  - **Status:** `ACCEPTED WITH LIMITATIONS`
  - **Implementation accepted SHA:** `4e9c48951ebded5fd801df524c45914e3d9f16e3`
  - **PR #3:** https://github.com/ntrungz0704/RealEstateManagement/pull/3
  - **Final merge commit / `main` SHA:** `38c9371de813bb2cae09d13845cc05dcee57aebb`
  - Implementation đã được Project Owner chấp nhận và Git Closeout hoàn tất (không bao gồm production deployment/release).
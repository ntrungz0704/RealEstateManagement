# WP-09 — KẾ HOẠCH KIỂM THỬ (TEST PLAN — FINAL)

- **Backend:** `requireAuth` (401), `GET /api/v1/backups`, `POST /api/v1/backups` (201, 409 lock), `POST /api/v1/backups/:id/restore` (xác thực manifest, safety backup bắt buộc, `restartRequired: true`, 400 path traversal, 404/409/503), Export/Import (`.zip` hợp lệ, sai manifest bị từ chối, không ghi đè, không tự Restore), `GET /api/v1/backups/recovery-status`.
- **Integration (Multi-process Windows):** Tạo backup qua API -> `prepareRestore()` -> Process A thoát -> Process B `buildApp()` chạy `recoverPendingRestore()` -> xác minh dữ liệu WP-04..WP-07 (Customers, Interactions/Appointments/Tasks, Dashboard, Shortlist) còn nguyên vẹn.
- **Frontend:** Loading, Empty, Error (+ Retry), Create backup, Restore confirmation, Restart-required banner, Export/Import, Responsive `1440px`..`360px`.


## Accepted Limitations / Preserved Test Gaps

- **L-01 — GitHub Actions CI:** Repository chưa có workflow CI được cấu hình; GitHub Actions CI chưa được chạy. Các kết quả kiểm thử được ghi nhận là kết quả chạy trong môi trường local.
- **L-02 — Windows symlink test:** Một test trong `media.security.test.ts` bị skip do giới hạn quyền/khả năng hỗ trợ symlink trên môi trường Windows.
- **L-03 — Partial preservation coverage:** Case C kiểm tra một SQLite record đại diện và SHA-256 của một media file trước/sau lỗi staging; không chứng minh byte equality của toàn bộ database và media storage.
- **L-04 — Staging artifact inventory:** Chưa có bằng chứng kiểm kê toàn diện mọi partial staging artifact sau lỗi staging. Không tuyên bố toàn bộ staging artifacts đã được dọn dẹp hoặc không còn tồn tại nếu chưa có bằng chứng.

## Final Regression Results (Accepted HEAD `4e9c48951ebded5fd801df524c45914e3d9f16e3`)

- **Backend:** 24/24 test files; 145 passed, 1 skipped.
- **Frontend:** 13/13 test files; 39 passed.
- **Typecheck:** PASS.
- **Lint:** PASS.
- **Build:** PASS.
- **`git diff --check`:** PASS.
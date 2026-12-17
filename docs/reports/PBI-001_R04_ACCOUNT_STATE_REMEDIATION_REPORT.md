# PBI-001 — R-04 Account-State Isolation Remediation Report

> **Dự án:** Real Estate CRM & Property Source Management  
> **Ngày thực hiện:** 2026-12-17  
> **Trạng thái:** `PASS WITH LIMITATIONS` *(Chờ Project Owner review; không tự tuyên bố ACCEPTED)*

---

## 1. Git & Branch Evidence
- **Repository:** `ntrungz0704/RealEstateManagement`
- **Base Branch:** `fix/pbi-001-r04-timing-remediation`
- **Base Commit SHA:** `083a3c94e68343537ab3ca3d436708300cc08ec8`
- **New Branch:** `fix/pbi-001-r04-account-state-remediation`
- **Branch URL:** https://github.com/ntrungz0704/RealEstateManagement/tree/fix/pbi-001-r04-account-state-remediation
- **Final Commit SHA & Commit URL:** Ghi nhận trực tiếp từ `git rev-parse HEAD` trong thông báo bàn giao cuối cùng.

---

## 2. Root Cause
Trong `AuthService.login()`, sau khi chạy `verifyPassword(password, account.passwordHash)` và tính `passwordMatches = verified && usernameMatches`, nhánh `if (!passwordMatches)` đã gộp chung trường hợp **sai username** với **đúng username nhưng sai password**. Do đó, mọi request với username không tồn tại đều đi vào nhánh cập nhật SQLite, làm tăng `failed_login_attempts`, cập nhật `updated_at` và có thể kích hoạt `locked_until` trên tài khoản duy nhất của hệ thống.

---

## 3. Remediation Design & Verified Unchanged Fields
- Khi `account` tồn tại nhưng `account.username !== username`:
  1. Vẫn chạy `verifyPassword(password, account.passwordHash)` và hủy kết quả.
  2. Trả về ngay `401 INVALID_CREDENTIALS` (`"Tên đăng nhập hoặc mật khẩu không chính xác."`) **trước** nhánh ghi DB.
  3. Không tạo session (kể cả khi `password` vô tình khớp với mật khẩu tài khoản thật).
  4. **Các trường trạng thái tài khoản được xác minh giữ nguyên 100% không đổi:** `failed_login_attempts`, `locked_until`, `updated_at` (và `last_login_at`, `password_hash`).
- Khi `username` khớp nhưng `verified === false`: giữ nguyên logic tăng atomic `failed_login_attempts` và khóa 15 phút ở lần thứ 5.

---

## 4. Files Changed
- `app/backend/src/modules/auth/auth.service.ts` — Tách nhánh `if (!usernameMatches)` trả `401` ngay sau `verifyPassword()`, không ghi DB.
- `app/backend/tests/auth.security.test.ts` — Bổ sung 3 bộ test mới (`Test A & B`, `Test C & D`, `Test E`) trong `R-04 Account-State Isolation (Unknown Username)`.
- `docs/reports/PBI-001_R04_ACCOUNT_STATE_REMEDIATION_REPORT.md` — Báo cáo này.

---

## 5. Tests Added & Full Regression Results

| Check | Result | Evidence |
|---|---|---|
| **Test A & B (Unknown username + wrong/correct pw)** | **PASS** | `verifyPassword` gọi 1 lần trên `storedHash`, trả `401`, `0` session mới; `failed_login_attempts`, `locked_until`, `updated_at` giữ nguyên. |
| **Test C & D (Known lockout & unknown while locked)** | **PASS** | 5 lần sai username thật → khóa 15m (`429`); request username lạ khi đang khóa không kéo dài `locked_until` hay đổi `updated_at`. |
| **Test E (Concurrent unknown-username burst)** | **PASS** | 6 request username lạ đồng thời trả `401`, không làm thay đổi `failed_login_attempts`, `locked_until`, `updated_at`. |
| **Test F (Full R-04 & Backend Regression)** | **PASS** | `npm.cmd run test --workspace=app/backend` — 4 files, **24/24 passed**. |
| **Frontend Test Suite** | **PASS** | `npm.cmd run test --workspace=app/frontend` — 1 file, **3/3 passed**. |
| **Typecheck / Lint / Build / Format** | **PASS** | `typecheck`, `lint`, `build:backend`, `build:frontend`, `format:check` đều exit code `0`. |

---

## 6. Remaining Timing Limitations & Security Trade-offs
- **Trade-off trung thực:** Việc bỏ qua bước ghi DB (`UPDATE user_accounts`) cho nhánh unknown username tạo ra chênh lệch nhỏ (vài mili-giây của 1 câu `UPDATE` SQLite) so với nhánh known username sai mật khẩu. Đây là đánh đổi có chủ đích và bắt buộc để bảo vệ tính toàn vẹn tài khoản, ngăn kẻ tấn công dùng username rác để khóa tài khoản thật (DoS). Không tuyên bố constant-time tuyệt đối.
- **Scope Confirmation:** **Không** triển khai `PBI-002`, **không** đổi driver SQLite, **không** đổi tham số hash hay chính sách lockout, **không** merge hay deploy.

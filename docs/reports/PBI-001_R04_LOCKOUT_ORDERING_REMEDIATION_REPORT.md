# PBI-001 — Final R-04 Lockout Ordering Remediation Report

> **Dự án:** Real Estate CRM & Property Source Management  
> **Ngày thực hiện:** 2026-12-17  
> **Trạng thái:** `PASS WITH LIMITATIONS` *(Chờ Project Owner review; không tự tuyên bố ACCEPTED)*

---

## 1. Git & Branch Evidence
- **Repository:** `ntrungz0704/RealEstateManagement`
- **Base Branch:** `fix/pbi-001-r04-account-state-remediation`
- **Base Commit SHA:** `66635752dd85d3abcd8487069c6682a6783fda0b`
- **Feature Branch:** `fix/pbi-001-r04-lockout-ordering-remediation`
- **Branch URL:** https://github.com/ntrungz0704/RealEstateManagement/tree/fix/pbi-001-r04-lockout-ordering-remediation
- **Final Commit SHA & Commit URL:** Ghi nhận trực tiếp từ `git rev-parse HEAD` trong thông báo bàn giao cuối cùng.

---

## 2. Root Cause
Trong `AuthService.login()`, khối kiểm tra và xóa khóa hết hạn (`if (account.lockedUntil)`) nằm **trước** bước kiểm tra `account.username === username`. Điều này gây ra 2 vấn đề:
1. Username không tồn tại vẫn nhận `429 ACCOUNT_LOCKED` khi tài khoản thật đang bị khóa (làm lộ trạng thái khóa của tài khoản thật).
2. Khi thời gian khóa đã hết hạn, request với username không tồn tại có thể kích hoạt câu lệnh `UPDATE` xóa khóa trên tài khoản thật trước khi kiểm tra username.

---

## 3. Implementation & Control-Flow Ordering
Thứ tự xử lý mới trong `AuthService.login()`:
1. Lấy bản ghi tài khoản duy nhất (`if (!account)` → `400 NOT_INITIALIZED`).
2. Kiểm tra `const usernameMatches = account.username === username`.
3. **Nếu `!usernameMatches`:** Chạy `verifyPassword(password, account.passwordHash)` (1 lần), hủy kết quả và trả ngay `401 INVALID_CREDENTIALS` — **không** kiểm tra `lockedUntil`, **không** xóa khóa hết hạn, **không** ghi DB, **không** tạo session.
4. **Nếu `usernameMatches`:** Mới kiểm tra `account.lockedUntil` (trả `429` nếu còn hạn; xóa khóa atomic nếu hết hạn), sau đó chạy `verifyPassword()`, xử lý atomic increment/lockout nếu sai hoặc tạo session nếu đúng.

---

## 4. Test A–F & Full Regression Results

| Check | Result | Evidence |
|---|---|---|
| **Test A (Unknown username, active lockout)** | **PASS** | Trả `401` (không phải `429`), `0` session mới, `failed_login_attempts`, `locked_until`, `updated_at` giữ nguyên. |
| **Test B (Unknown username, expired lockout)** | **PASS** | Trả `401`, `0` session mới, khóa hết hạn **không** bị xóa, mọi trường tài khoản giữ nguyên. |
| **Test C (Known username, active lockout)** | **PASS** | Trả `429 ACCOUNT_LOCKED`, không tạo session, trạng thái khóa giữ nguyên. |
| **Test D (Known username, expired lockout)** | **PASS** | Xóa khóa hết hạn và đăng nhập thành công (`200`) với mật khẩu đúng. |
| **Test E & F (R-04 & Full Backend Regression)** | **PASS** | `npm.cmd run test --workspace=app/backend` — 4 files, **24/24 passed**. |
| **Frontend Test Suite** | **PASS** | `npm.cmd run test --workspace=app/frontend` — 1 file, **3/3 passed**. |
| **Typecheck / Lint / Build / Format** | **PASS** | `typecheck`, `lint`, `build:backend`, `build:frontend`, `format:check` đều exit code `0`. |

---

## 5. Files Changed & Scope Confirmation
- **Changed Files:** `app/backend/src/modules/auth/auth.service.ts`, `app/backend/tests/auth.security.test.ts`, `docs/reports/PBI-001_R04_LOCKOUT_ORDERING_REMEDIATION_REPORT.md`.
- **Remaining Limitations:** Chênh lệch nhỏ (vài ms của `UPDATE` SQLite) giữa nhánh unknown username (không ghi DB) và nhánh known username sai mật khẩu; không tuyên bố constant-time tuyệt đối.
- **Confirmations:** Không triển khai `PBI-002`, không đổi driver SQLite, không merge, không deploy.

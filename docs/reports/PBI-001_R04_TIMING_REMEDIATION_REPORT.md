# PBI-001 — Final R-04 Timing Equalization Remediation Report

> **Dự án:** Real Estate CRM & Property Source Management  
> **Ngày thực hiện:** 2026-12-17  
> **Trạng thái:** `PASS WITH LIMITATIONS` *(Chờ Project Owner review; không tự tuyên bố ACCEPTED)*

---

## 1. Git & Branch Evidence
- **Repository:** `ntrungz0704/RealEstateManagement`
- **Base Branch:** `fix/pbi-001-final-security-remediation`
- **Base Commit SHA:** `633c3ee6ea1f82aa91b10f8a9b0f19fafb6acd42`
- **Feature Branch:** `fix/pbi-001-r04-timing-remediation`
- **Branch URL:** https://github.com/ntrungz0704/RealEstateManagement/tree/fix/pbi-001-r04-timing-remediation
- **Final Commit SHA & Commit URL:** Ghi nhận trực tiếp từ `git rev-parse HEAD` trong thông báo bàn giao cuối cùng.

---

## 2. Root Cause Analysis (`R-04-A` & `R-04-B`)
1. **`R-04-A` (Cold-start dummy hash generation):** Trước đây, `getDummyPasswordHash()` sinh hash giả lười biếng (lazy) ở lần đăng nhập sai username đầu tiên sau khi khởi động ứng dụng, khiến request đầu tiên tốn thêm 1 lần `hashPassword()` (~940 ms) so với request sai mật khẩu trên tài khoản đã tồn tại.
2. **`R-04-B` (Legacy hash work-factor discrepancy):** Dummy hash dùng cấu hình hiện hành (`N=32768, r=8, p=3`), trong khi tài khoản legacy dùng `N=16384, r=8, p=1`. Sự khác biệt chi phí tính toán giữa 2 cấu hình tạo ra chênh lệch thời gian có thể quan sát được khi tài khoản legacy chưa đăng nhập thành công để rehash.

---

## 3. Chosen Remediation Design & Security Rationale
Vì hệ thống là **Single-user** (`user_accounts` có tối đa 1 bản ghi được cưỡng chế bởi `idx_user_accounts_single_row`):
- Khi `account` tồn tại và `account.username !== username`, `AuthService.login()` **luôn chạy `verifyPassword(password, account.passwordHash)`** và **hủy kết quả** (`const passwordMatches = verified && usernameMatches`).
- **Lợi ích bảo mật:**
  1. Không bao giờ gọi `hashPassword()` trong luồng login để tạo dummy hash (loại bỏ hoàn toàn `R-04-A` cold-start).
  2. Cả hai nhánh *sai username* và *đúng username nhưng sai password* đều thực thi `verifyPassword` trên **cùng một `account.passwordHash`** (dù là legacy `N=16384, r=8, p=1` hay hiện hành `N=32768, r=8, p=3`), loại bỏ hoàn toàn `R-04-B`.
  3. Không trả kết quả xác thực thật, không tạo session, và giữ nguyên toàn bộ cơ chế lockout (5 lần / 15 phút), atomic counter và kiểm tra malformed hash.
  4. Khi chưa có tài khoản (`!account`), hệ thống trả `400 NOT_INITIALIZED` ngay trước bước băm, không kích hoạt hash tốn tài nguyên.

---

## 4. Files Changed
- `app/backend/src/modules/auth/auth.service.ts` — Bỏ `getDummyPasswordHash` khỏi luồng `login()`, luôn verify trên `account.passwordHash` và hủy kết quả khi `username` không khớp; cập nhật `AuthCryptoDeps` dùng `hashPassword` spy.
- `app/backend/tests/auth.security.test.ts` — Thay thế test R-04 cũ bằng bộ test đầy đủ **Test A–F** (cold-start không gọi `hashPassword`, đúng/sai username dùng cùng `storedHash` cho cả legacy & current, không tạo session).
- `docs/reports/PBI-001_R04_TIMING_REMEDIATION_REPORT.md` — Báo cáo này.

---

## 5. Mandatory Tests & Full Regression Results

| Check | Result | Evidence |
|---|---|---|
| **Test A–C, E (Cold-start, Unknown & Current Hash)** | **PASS** | `auth.security.test.ts`: `hashSpy` gọi `0` lần, `verifySpy` gọi `1` lần trên `storedHash`, `401` giống hệt nhau, `0` session mới. |
| **Test D (Legacy Hash `N=16384,r=8,p=1`)** | **PASS** | `auth.security.test.ts`: cả unknown & known username đều gọi `verifyPassword` trên cùng `legacyHash` và trả `401` giống nhau. |
| **Test F (Malformed Hash Protection)** | **PASS** | `auth.security.test.ts`: 21 mẫu hash lỗi/vượt trần bị từ chối trước khi gọi `scrypt`; lỗi runtime trả `401`. |
| **Backend Test Suite (Test G Regression)** | **PASS** | `npm.cmd run test --workspace=app/backend` — 4 files, **21/21 passed** (`health` 4, `auth` 4, `auth.hardening` 5, `auth.security` 8). |
| **Frontend Test Suite** | **PASS** | `npm.cmd run test --workspace=app/frontend` — 1 file, **3/3 passed**. |
| **Typecheck (Backend + Frontend)** | **PASS** | `npm.cmd run typecheck` — exit code `0`. |
| **Lint (Backend + Frontend)** | **PASS** | `npm.cmd run lint` — exit code `0`. |
| **Backend & Frontend Build** | **PASS** | `tsc -p tsconfig.json` & `vite build` — exit code `0`. |
| **Format Check** | **PASS** | `prettier --check "app/**/*.{ts,tsx,css,json}"` — exit code `0`. |

---

## 6. Remaining Limitations & Scope Confirmation
- **Limitations:** Không tuyên bố constant-time tuyệt đối trước mọi side-channel timing attack; mục tiêu đạt được là loại bỏ hoàn toàn chênh lệch tính toán có thể tránh được (`R-04-A` và `R-04-B`). Các giới hạn local HTTP (`SameSite=Strict`, chưa có `Secure` flag, `@libsql/client` Windows file-handle) giữ nguyên như các báo cáo trước.
- **Scope Confirmation:** **Không** triển khai `PBI-002` hay bất kỳ tính năng ngoài phạm vi; **không** đổi driver SQLite; **không** sửa branch cũ; **không** merge hay deploy.

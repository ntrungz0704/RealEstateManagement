# PBI-001 FINAL SECURITY REMEDIATION REPORT

> **Dự án:** Real Estate CRM & Property Source Management  
> **Ngày thực hiện:** 2026-12-17  
> **Trạng thái:** `PASS WITH LIMITATIONS` *(Chờ Project Owner review & acceptance; không tự tuyên bố ACCEPTED)*

---

## 1. Executive Summary

- **Kết quả tổng thể:** **`PASS WITH LIMITATIONS`** (toàn bộ 4 hạng mục `R1`–`R4`, Migration Safety và 23/23 test tự động đều đạt `PASS`; giữ trung thực các giới hạn vốn có của ứng dụng local HTTP & driver `@libsql/client`).
- **Những vấn đề đã xử lý:**
  1. **R1 (OWASP scrypt):** Chuyển từ `N=32768, r=8, p=2` (không thuộc danh sách OWASP) sang tổ hợp chính thức của OWASP Password Storage Cheat Sheet **`N=32768 (2^15), r=8, p=3`** kèm benchmark thực tế trên Windows.
  2. **R2 (Strict Hash Validation & Resource Bounds):** Triển khai kiểm tra định dạng chặt chẽ (`parseAndValidateStoredHash`), giới hạn cứng `N`/`r`/`p`, bộ nhớ `64 MiB`, work factor `1,048,576`, `hardMaxMemBytes = 128 MiB`, và xử lý lỗi có kiểm soát (`verifyPassword` trả về `false` thay vì crash `500`), vẫn tương thích ngược với hash legacy `N=16384, r=8, p=1` và tự động rehash.
  3. **R3 (Security Tests):** Bổ sung 7 test mới trong `auth.security.test.ts` phủ đủ `R3.1` (R-04 dummy hash verification qua DI spy), `R3.2` (mixed concurrent lockout & không tăng counter quá 5), `R3.3` (21 malformed/out-of-bounds hash cases + simulated scrypt runtime error) và Migration Safety (>1 user account).
  4. **R4 (Full Regression Suite):** Toàn bộ `23/23` tests (Wave 0 + PBI-001 + Hardening + Security), typecheck, lint, build backend/frontend và format check đều `PASS`.
- **Những vấn đề còn tồn tại (Ngoài phạm vi PBI-001):** `TQ-01`, `TQ-02`, rủi ro giữ file handle Windows của `@libsql/client` (đánh giá trước `PBI-019`), và các giới hạn bảo mật local HTTP (Mục 9).

---

## 2. Git Evidence

- **Repository:** `ntrungz0704/RealEstateManagement`
- **Base Branch:** `fix/pbi-001-auth-hardening`
- **Base Commit SHA:** `27f240d77735a6ca46de4c07cee5e1cef8367f47`
- **Feature Branch:** `fix/pbi-001-final-security-remediation`
- **Branch URL:** https://github.com/ntrungz0704/RealEstateManagement/tree/fix/pbi-001-final-security-remediation
- **Final Commit SHA & Commit URL:** Ghi nhận trực tiếp từ kết quả `git rev-parse HEAD` sau khi commit & push trong thông báo bàn giao cuối cùng.
- **Danh sách file thay đổi:**
  - `app/backend/src/modules/auth/password.ts` (R1 OWASP `N=32768, r=8, p=3`; R2 strict validation, resource bounds & controlled failure)
  - `app/backend/src/modules/auth/auth.service.ts` (DI `AuthCryptoDeps` phục vụ spy kiểm thử R-04 không xâm lấn)
  - `app/backend/src/app.ts` (truyền tùy chọn `authCryptoDeps` vào `AuthService`)
  - `app/backend/src/core/db/migrate.ts` (kiểm tra an toàn `COUNT(*) > 1` trước khi tạo unique index, abort rõ ràng không xóa dữ liệu)
  - `app/backend/tests/auth.hardening.test.ts` (cập nhật kỳ vọng rehash sang `scrypt$32768$8$3$`)
  - `app/backend/tests/auth.security.test.ts` (bổ sung 7 test bảo mật cho R3.1, R3.2, R3.3 và Migration Safety)
  - `app/backend/vitest.config.ts` (tăng `testTimeout` lên `25000ms` phù hợp độ trễ OWASP scrypt khi chạy chuỗi 9 request tuần tự)
  - `docs/reports/PBI-001_FINAL_SECURITY_REMEDIATION_REPORT.md` (báo cáo này)

---

## 3. R1 — Scrypt Configuration & Windows Benchmark

- **Nguồn đối chiếu chính thức:** OWASP Password Storage Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- **Cấu hình được chọn:** **`N = 32768 (2^15), r = 8, p = 3`**, `keyLen = 64 bytes`, `salt = 16 bytes` (thuộc đúng danh sách 5 tổ hợp scrypt do OWASP công bố; mức RAM ước tính `128 * N * r = 32 MiB`, giới hạn cứng `hardMaxMemBytes = 128 MiB`).
- **Kết quả Benchmark thực tế trên máy Windows dự án (Node `v26.14.0`):**

| Tổ hợp OWASP | RAM ước tính | `maxmem` | Hash time | Verify time | 5 verify liên tiếp (Tổng / TB) |
|---|---|---|---|---|---|
| **`N=32768, r=8, p=3` (Đã chọn)** | **32 MiB** | **64–128 MiB** | **940.4 ms** | **898.8 ms** | **4,569.3 ms / 913.9 ms** |
| `N=65536, r=8, p=2` | 64 MiB | 128 MiB | 1,300.3 ms | 1,311.6 ms | 6,288.2 ms / 1,257.6 ms |
| `N=131072, r=8, p=1` | 128 MiB | 256 MiB | 1,317.7 ms | 1,351.9 ms | 6,604.8 ms / 1,321.0 ms |

- **Lý do lựa chọn & Tác động trải nghiệm:** `N=32768, r=8, p=3` đạt chuẩn OWASP, phản hồi đăng nhập dưới 1 giây (~0.9s) trên máy cá nhân, chỉ tiêu thụ ~32 MiB RAM/lần xác thực (thấp nhất trong 3 mức), không gây áp lực bộ nhớ khi xử lý nhiều request liên tiếp và không hạ chuẩn bảo mật.

---

## 4. R2 — Hash Validation & Resource Bounds

- **Format validation (`parseAndValidateStoredHash`):**
  - Đúng 6 phần cách nhau bằng `$` với tiền tố `scrypt`.
  - `N`, `r`, `p` phải khớp `/^[1-9]\d*$/` (số nguyên dương, không chấp nhận số thực, số âm, `0`, ký tự lạ).
  - `N` bắt buộc là lũy thừa của 2 (`(N & (N - 1)) === 0`).
  - `saltHex`: đúng 32 ký tự hex (`/^[0-9a-fA-F]+$/`, 16 bytes).
  - `derivedHex`: đúng 128 ký tự hex (`/^[0-9a-fA-F]+$/`, 64 bytes).
- **Giới hạn tài nguyên cứng (`SCRYPT_BOUNDS`):**
  - `16384 <= N <= 65536`, `8 <= r <= 16`, `1 <= p <= 5`.
  - Giới hạn bộ nhớ làm việc ước tính: `128 * N * r <= 64 MiB`.
  - Giới hạn work factor CPU: `N * r * p <= 1,048,576`.
  - Hằng số cố định `hardMaxMemBytes = 128 MiB` (không bao giờ tăng động theo dữ liệu đọc từ DB).
- **Controlled failure:** Mọi hash sai định dạng, vượt giới hạn hoặc phát sinh lỗi runtime từ `scrypt` đều được bắt an toàn và trả về `false` → API trả `401 INVALID_CREDENTIALS`, không crash `500`, không lộ hash, không ghi đè hash lỗi, không xóa tài khoản.
- **Legacy compatibility & Rehash:** Hash legacy hợp lệ (`scrypt$16384$8$1$...`) và hash tạm (`scrypt$32768$8$2$...`) đều nằm trong tập giới hạn tương thích, verify thành công và tự động rehash lên `scrypt$32768$8$3$...` sau khi đăng nhập thành công.

---

## 5. R3 — Security Tests (`app/backend/tests/auth.security.test.ts`)

1. **R3.1 (`R-04` Dummy hash):** Dùng DI spy (`authCryptoDeps`) xác nhận username không tồn tại gọi `getDummyPasswordHash()` và `verifyPassword(password, dummyHash)`; username tồn tại gọi `verifyPassword(password, storedHash)` và không gọi dummy; cả hai trả response `401` hoàn toàn giống nhau. *(Không tuyên bố constant-time tuyệt đối)*.
2. **R3.2 (Mixed concurrent lockout):**
   - *Case A:* 8 request sai mật khẩu đồng thời → 4 `401`, 4 `429`; `failed_login_attempts` dừng chính xác tại `5` (không tăng quá 5); `locked_until = now + 15 phút`.
   - *Case B:* Đợt request hỗn hợp đúng & sai đồng thời tại mốc 4 lần sai (không giả định thứ tự thực thi) + đợt request hỗn hợp trong lúc đang khóa → mọi request trong lúc khóa đều trả `429`, request đúng mật khẩu không xóa `locked_until` và không tăng bộ đếm.
   - *Case C:* Lockout persistence qua đóng/mở lại file SQLite và mở khóa sau 15 phút tiếp tục `PASS` trong `auth.hardening.test.ts`.
3. **R3.3 (Hash validation):** Kiểm thử 21 mẫu hash bất hợp lệ (N không phải lũy thừa 2, N/r/p vượt giới hạn hoặc bằng 0, work factor/RAM vượt trần, sai cấu trúc, non-hex, sai độ dài) chứng minh bị từ chối **trước khi** gọi `scrypt` (`spyDerive` gọi 0 lần); kiểm thử lỗi runtime `scrypt` & hash hỏng trong DB trả `401` không ghi đè/không xóa user; kiểm thử hash mới `N=32768, r=8, p=3` và hash interim `N=32768, r=8, p=2`.

---

## 6. R4 — Regression Results

| Check | Result | Evidence |
|---|---|---|
| Backend tests | **PASS** | `npm.cmd run test --workspace=app/backend` — 4 files, **20/20 passed** (`health` 4, `auth` 4, `auth.hardening` 5, `auth.security` 7) |
| Frontend tests | **PASS** | `npm.cmd run test --workspace=app/frontend` — 1 file, **3/3 passed** (`App.test.tsx`) |
| Backend typecheck | **PASS** | `tsc --noEmit -p tsconfig.json` — exit code `0` |
| Frontend typecheck | **PASS** | `tsc --noEmit -p tsconfig.json` — exit code `0` |
| Backend lint | **PASS** | `eslint src tests` — exit code `0`, 0 errors/warnings |
| Frontend lint | **PASS** | `eslint src tests` — exit code `0`, 0 errors/warnings |
| Backend build | **PASS** | `tsc -p tsconfig.json` — exit code `0` |
| Frontend build | **PASS** | `vite build` — `dist/index.html`, CSS `9.11 kB`, JS `231.96 kB`, exit code `0` |
| Format check | **PASS** | `prettier --check "app/**/*.{ts,tsx,css,json}"` — `All matched files use Prettier code style!` |
| Wave 0 regression | **PASS** | `health.test.ts` 4/4 passed (persistent SQLite WAL, FTS5 tiếng Việt, reopen, degraded health, path safety) |
| PBI-001 regression | **PASS** | `auth.test.ts` 4/4 + `auth.hardening.test.ts` 5/5 + `auth.security.test.ts` 7/7 passed |

---

## 7. Migration Safety

- **Tương thích DB hiện có:** Chạy idempotent an toàn trên DB sạch, DB Wave 0 (0 user) và DB PBI-001 hiện có (1 user hợp lệ).
- **Edge case nhiều tài khoản (`COUNT(*) > 1`):** `applyAuthMigrations()` kiểm tra `SELECT COUNT(*) FROM user_accounts` trước khi tạo `idx_user_accounts_single_row`. Nếu `cnt > 1`, migration **dừng ngay với thông báo lỗi rõ ràng**, **không tự xóa**, **không tự chọn tài khoản giữ lại** và **không làm mất dữ liệu** (đã kiểm chứng bằng unit test trong `auth.security.test.ts`).
- **Quy trình khôi phục thủ công nếu gặp >1 tài khoản:**
  1. Dừng ứng dụng và sao lưu nguyên file SQLite (`.sqlite`, `-wal`, `-shm`).
  2. Mở DB bằng công cụ SQLite, kiểm tra bảng `user_accounts` để xác định tài khoản hợp lệ cần giữ.
  3. Xóa thủ công bản ghi trùng ngoài ý muốn sao cho chỉ còn tối đa 1 dòng.
  4. Khởi động lại ứng dụng để migration tạo chỉ mục duy nhất `idx_user_accounts_single_row`.

---

## 8. Scope Compliance
- **Không** triển khai `PBI-002` hay bất kỳ PBI nào ngoài `PBI-001`.
- **Không** đổi database driver (giữ nguyên `@libsql/client` + Drizzle ORM).
- **Không** sửa các branch cũ (`feat/pbi-001-single-user-auth`, `fix/pbi-001-auth-hardening`).
- **Không** force-push, **không** merge, **không** deploy, **không** thay đổi session timeout (24h) hay lockout policy (5 lần / 15 phút).

---

## 9. Known Limitations
1. Không khẳng định hệ thống đạt constant-time tuyệt đối trước side-channel timing attack (chỉ giảm thiểu đáng kể sai lệch nhánh bằng dummy hash).
2. Ứng dụng chạy local HTTP (`http://127.0.0.1`) nên cookie chưa gắn cờ `Secure`; bảo vệ CSRF hiện dựa trên `SameSite=Strict` và single CORS origin `http://127.0.0.1:5173` (chưa có CSRF token header riêng).
3. Giữ nguyên rủi ro Windows file-handle của `@libsql/client` để đánh giá trước `PBI-019`.
4. `TQ-01` & `TQ-02` vẫn giữ nguyên trạng thái `OPEN`.

---

## 10. Project Owner Review Checklist
- [ ] Xác nhận chấp nhận cấu hình OWASP `scrypt` `N=32768, r=8, p=3` (~0.9s/login trên Windows).
- [ ] Review giới hạn `SCRYPT_BOUNDS` và cách xử lý malformed hash trong `password.ts`.
- [ ] Review bộ test R3.1, R3.2, R3.3 và Migration Safety trong `auth.security.test.ts`.
- [ ] Xác nhận chấp nhận (hoặc yêu cầu bổ sung) các giới hạn ở Mục 9 trước khi ký duyệt **PBI-001** và cấp phép **PBI-002**.

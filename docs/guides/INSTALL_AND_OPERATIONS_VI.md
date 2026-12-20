# HƯỚNG DẪN CÀI ĐẶT & VẬN HÀNH — REAL ESTATE MANAGEMENT (DOC-01B)

- **Phiên bản tài liệu:** 1.0 (MVP)
- **Ngày cập nhật:** 2026-12-21
- **Hệ điều hành hỗ trợ chính:** Windows 10 / Windows 11 (Desktop-first, chạy cục bộ).

---

## 1. Yêu cầu môi trường
- **Node.js:** Phiên bản LTS 20+ (đã kiểm chứng trên Node `v26.14.0`, npm `11.21.3`).
- **Git:** Phiên bản mới nhất cho Windows.
- **Trình duyệt:** Chrome, Edge hoặc Firefox bản mới nhất.
- **Dung lượng đĩa trống:** Tối thiểu 2 GB (khuyến nghị ổ đĩa NTFS khỏe mạnh, không lỗi sector).

## 2. Cài đặt từ mã nguồn
Mở PowerShell tại thư mục dự án (ví dụ `E:\RealEstateManagement`):

```powershell
# Cài đặt sạch toàn bộ dependencies theo package-lock.json
npm.cmd ci
```

> **Lưu ý:** Không tự ý xóa hoặc chỉnh sửa `package-lock.json`. Nếu gặp lỗi `node_modules` bị hỏng trên Windows, hãy đổi tên `node_modules` cũ và chạy lại `npm.cmd ci`.

## 3. Khởi động ứng dụng cục bộ
Mở 2 cửa sổ PowerShell riêng biệt tại thư mục gốc dự án:

**Cửa sổ 1 — Backend API (Fastify + SQLite, cổng `3001`):**
```powershell
npm.cmd run dev --workspace=app/backend
```

**Cửa sổ 2 — Frontend Web UI (Vite + React, cổng `5173`):**
```powershell
npm.cmd run dev --workspace=app/frontend
```

Sau khi cả hai khởi động xong, mở trình duyệt truy cập:
- Giao diện chính: `http://127.0.0.1:5173` (hoặc `http://localhost:5173`)
- Kiểm tra sức khỏe API: `http://127.0.0.1:3001/api/v1/health`

## 4. Vị trí dữ liệu cục bộ & Biến môi trường
Mọi dữ liệu nghiệp vụ nằm hoàn toàn trên máy tính của bạn:
- **Database SQLite (chế độ WAL + FTS5):** `app/backend/data/db/app.sqlite`
- **Thư mục ảnh / tài liệu đính kèm:** `app/backend/data/media/`
- **Thư mục sao lưu cục bộ:** `app/backend/data/backups/` và `app/backend/data-backups/`

Các biến môi trường chính (được cấu hình mặc định trong `app/backend/src/core/config/env.ts`, không đưa mật khẩu hay khóa bí mật vào Git):
- `HOST`: Mặc định `127.0.0.1` (chỉ lắng nghe cục bộ, không mở ra Internet).
- `PORT`: Mặc định `3001`.
- `DATA_DIR`: Mặc định `./data`.
- `DATABASE_PATH`: Mặc định `./data/db/app.sqlite`.
- `SESSION_TIMEOUT_HOURS`: Mặc định `24`.
- `LOGIN_MAX_ATTEMPTS`: Mặc định `5`; `LOGIN_LOCKOUT_MINUTES`: Mặc định `15`.

## 5. Quy trình Sao lưu & Khôi phục an toàn
1. **Sao lưu định kỳ:** Vào `/settings` → bấm **Tạo bản sao lưu** → tải file `.zip` về ổ đĩa khác hoặc bộ nhớ dự phòng an toàn.
2. **Khôi phục (Restore):** Vào `/settings` → chọn bản sao lưu hợp lệ (hoặc tải file `.zip` lên) → bấm **Khôi phục**.
3. Hệ thống tự động tạo **Safety Backup** trước khi chuẩn bị khôi phục, sau đó chuyển sang trạng thái chờ khởi động lại (`RESTART_REQUIRED`).
4. **Khởi động lại Backend:** Dừng tiến trình backend (`Ctrl+C`) và chạy lại `npm.cmd run dev --workspace=app/backend`. Khi khởi động lại, `RestoreService` tự động hoàn tất thay thế DB/Media và kiểm tra toàn vẹn.

## 6. Kiểm thử & Cập nhật an toàn
Trước khi cập nhật mã nguồn mới:
1. Tạo bản sao lưu DB tại `/settings`.
2. Dừng backend và frontend.
3. Chạy kiểm tra chất lượng khi cần:
```powershell
npm.cmd run typecheck --workspace=app/backend
npm.cmd run typecheck --workspace=app/frontend
npm.cmd run lint --workspace=app/frontend
npm.cmd run build --workspace=app/frontend
npm.cmd run test --workspace=app/frontend
```
*(Với backend test suite trên Windows, khuyến nghị chạy trong `app/backend`: `npx.cmd vitest run --maxWorkers=2`.)*

## 7. Xử lý sự cố thường gặp
- **Trình duyệt báo không kết nối được backend:** Kiểm tra cửa sổ PowerShell backend đang chạy ở cổng `3001` và truy cập đúng `http://127.0.0.1:5173`.
- **Lỗi `EBUSY` / khóa file SQLite khi khôi phục trên Windows:** Đảm bảo chỉ có đúng 1 tiến trình backend đang mở file `app.sqlite`; đóng các phần mềm đọc SQLite ngoài (như DB Browser) trước khi khởi động lại.
- **Lỗi `SyntaxError` trong `node_modules` sau khi máy tính tắt đột ngột:** Chạy `chkdsk E:` kiểm tra ổ đĩa, đổi tên thư mục `node_modules` lỗi và chạy lại `npm.cmd ci`.
- **Không đăng nhập được (429 / khóa tạm thời):** Chờ hết thời gian khóa (mặc định 15 phút) do nhập sai mật khẩu quá 5 lần.

# DEPLOYMENT — Hướng dẫn Triển khai & Vận hành Cục bộ (Local-first)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chờ Project Owner phê duyệt; chưa triển khai code)

---

## 1. Mô hình triển khai (Local Desktop Deployment)

Ứng dụng được thiết kế để chạy **hoàn toàn miễn phí trên máy tính cá nhân** (Windows / macOS / Linux) mà không yêu cầu máy chủ đám mây trả phí:

- **Chế độ vận hành tiêu chuẩn:** Chạy tiến trình Backend cục bộ trên `http://127.0.0.1:<PORT>` phục vụ cả API (`/api/v1/*`) và bản build tĩnh của Frontend SPA → Người dùng mở trực tiếp trên trình duyệt máy tính (Chrome/Edge/Firefox) với 1 lệnh khởi động duy nhất.
- **Tùy chọn đóng gói tương lai (Post-MVP):** Có thể đóng gói kèm bộ cài gọn nhẹ hoặc chạy qua Docker cục bộ nếu người dùng muốn chuẩn hóa môi trường.

---

## 2. Yêu cầu môi trường máy cá nhân (Prerequisites)

- **Hệ điều hành:** Windows 10/11, macOS hoặc Linux.
- **Runtime:** Node.js LTS (phiên bản ổn định tại thời điểm triển khai).
- **Phần cứng khuyến nghị:** RAM tối thiểu 4GB (8GB nếu chạy Playwright Crawler thường xuyên), ổ cứng trống >= 2GB cho dữ liệu và lịch sử Backup.
- **Trình duyệt:** Chrome / Edge / Firefox phiên bản mới.

---

## 3. Quy trình cài đặt & Vận hành dự kiến

1. **Cài đặt ban đầu:** Cài dependencies → Khởi tạo file `.env` cục bộ (port, thư mục lưu `DATA_DIR`, `BACKUP_DIR`) → Chạy database migration.
2. **Khởi động hằng ngày:** Chạy 1 script khởi động (ví dụ `start.bat` trên Windows hoặc `npm start`) → Tự động mở trình duyệt tới `http://127.0.0.1:<PORT>`.
3. **Thiết lập lần đầu (`AUTH-002`):** Tạo tài khoản quản lý duy nhất và cấu hình lịch sao lưu tự động (`SET-001`).

---

## 4. Quản lý Sao lưu, Nâng cấp & Khôi phục

- **Thư mục Backup:** Lưu tách biệt với thư mục mã nguồn (khuyến nghị người dùng trỏ thư mục phụ hoặc định kỳ copy sang ổ cứng ngoài / thư mục đồng bộ cá nhân để phòng hỏng ổ cứng).
- **Quy trình nâng cấp phiên bản (Upgrade):**
  1. Tự động hoặc thủ công tạo 1 bản Backup đầy đủ trước khi cập nhật mã nguồn.
  2. Cập nhật mã nguồn & build phiên bản mới.
  3. Chạy database migration (chỉ thêm/sửa an toàn, không xóa dữ liệu).
  4. Khởi động lại và kiểm tra.
- **Quy trình Rollback:** Nếu phiên bản mới gặp lỗi, quay lại mã nguồn cũ và khôi phục bản Backup vừa tạo ở bước 1.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng tài liệu kiến trúc triển khai và vận hành Local-first. |

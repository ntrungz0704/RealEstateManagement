# RealEstate CRM — Browser Extension (Manifest V3)

Extension thu thập tin đăng bất động sản công khai (`nhatot.com`, `batdongsan.com.vn`) theo lệnh trực tiếp của người dùng và gửi về máy chủ cục bộ `RealEstateManagement` qua pipeline **Canonical Ingestion**.

## Cài đặt trên Chrome / Edge
1. Mở `chrome://extensions` (hoặc `edge://extensions`).
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển).
3. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `app/extension`.
4. Đăng nhập vào RealEstate CRM tại `http://localhost:5173`.
5. Mở một tin đăng bất động sản trên `nhatot.com` hoặc `batdongsan.com.vn`, nhấn biểu tượng Extension → **Trích xuất tin đăng này** → kiểm tra/chỉnh sửa → **Gửi về RealEstate CRM**.

## Nguyên tắc bảo mật
- Chỉ yêu cầu quyền tối thiểu (`activeTab`, `scripting`, `http://127.0.0.1:3001/*`).
- Chỉ chạy khi người dùng chủ động bấm nút.
- Không đọc cookie, mật khẩu, token, hay lịch sử duyệt web.
- Không vượt CAPTCHA / Cloudflare; toàn bộ ảnh mặc định ở trạng thái fail-closed `PERMISSION_REQUIRED`.

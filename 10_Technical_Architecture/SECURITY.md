# SECURITY — Kiến trúc bảo mật cho ứng dụng Local-first

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ với `OQ-10`: 1 tài khoản username/password cục bộ, phân biệt rõ password hashing với full-disk encryption)

---

## 1. Phân tích & Biện pháp bảo mật (9 Hạng mục bắt buộc)

| STT | Hạng mục | Rủi ro chính | Biện pháp kỹ thuật áp dụng |
|---|---|---|---|
| **1** | **Local Data Protection** | Người khác trong cùng mạng LAN truy cập nhầm vào server cục bộ hoặc đọc file dữ liệu. | Backend **chỉ lắng nghe trên `127.0.0.1` (localhost)**, tuyệt đối không bind `0.0.0.0` mặc định. Thiết lập quyền đọc/ghi thư mục `data/` giới hạn cho user hệ điều hành hiện tại. |
| **2** | **Authentication (`OQ-10`)** | Tài khoản Single-user bị truy cập trái phép khi rời máy tính. | 1 tài khoản **username/password cục bộ** (không Google login, không multi-user). Băm mật khẩu bằng **Argon2id** (hoặc `bcrypt` cost >= 12), không bao giờ lưu plaintext. Phiên đăng nhập dùng **HttpOnly, SameSite=Strict Cookie** có session timeout và rate limiting. *(Lưu ý: Băm mật khẩu bảo vệ xác thực đăng nhập, **không** thay thế cho mã hóa toàn bộ ổ cứng / full-disk encryption của hệ điều hành như BitLocker/FileVault)*. |
| **3** | **Input Validation** | Dữ liệu lỗi, sai kiểu hoặc vượt giới hạn làm hỏng nghiệp vụ. | Validate 100% dữ liệu đầu vào tại tầng Backend bằng schema validator chặt chẽ (ví dụ `Zod`), không tin tưởng validation từ phía trình duyệt. |
| **4** | **File Upload Security** | File Excel/CSV giả mạo, quá dung lượng hoặc chứa CSV Formula Injection (`=CMD...`). | Kiểm tra phần mở rộng (`.xlsx`, `.csv`), giới hạn kích thước file tải lên, đọc file qua parser an toàn (không thực thi macro), và làm sạch tiền tố công thức (`=`, `+`, `-`, `@`) khi xuất dữ liệu ra CSV/Excel. |
| **5** | **SQL Injection** | Kẻ tấn công hoặc chuỗi tìm kiếm đặc biệt chèn mã SQL trái phép. | Sử dụng 100% **Parameterized Queries** thông qua ORM/Query Builder; tuyệt đối không nối chuỗi SQL thủ công, kể cả trong Natural Language Search và Custom Fields. |
| **6** | **XSS (Cross-Site Scripting)** | Dữ liệu crawl từ website bên ngoài chứa mã `<script>` độc hại chạy trên trình duyệt người dùng. | Tận dụng cơ chế auto-escape của Frontend framework; **tuyệt đối không** render HTML thô từ Crawler (`dangerouslySetInnerHTML` / `v-html`); thiết lập header `Content-Security-Policy (CSP)` chặt chẽ. |
| **7** | **CSRF** | Trang web độc hại mở trên tab khác gửi yêu cầu trái phép tới `http://127.0.0.1:<port>`. | Sử dụng Cookie `SameSite=Strict`, kiểm tra header `Origin`/`Referer` chỉ chấp nhận từ nguồn localhost của ứng dụng, kết hợp CSRF token cho các thao tác ghi (`POST/PUT/DELETE`). |
| **8** | **Backup Encryption** | File sao lưu bị sao chép ra USB/Cloud và bị đọc trộm. | Hỗ trợ tùy chọn **mã hóa file Backup bằng AES-256-GCM** với mật khẩu do người dùng đặt trước khi lưu/xuất file, đồng thời vẫn giữ checksum kiểm tra toàn vẹn. |
| **9** | **Sensitive Data Handling** | Lộ thông tin cá nhân khách hàng (SĐT, email) hoặc API key trong log/mã nguồn. | Không ghi PII khách hàng hay mật khẩu vào log ứng dụng; nếu sau này dùng AI API bên ngoài, không gửi thông tin định danh khách hàng (tên, SĐT) trong prompt; `.env` và `data/` luôn nằm trong `.gitignore`. |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng tài liệu phân tích và biện pháp bảo mật 9 hạng mục cho ứng dụng Local-first. |

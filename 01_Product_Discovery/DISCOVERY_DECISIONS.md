# DISCOVERY DECISIONS — Tổng hợp quyết định Product Discovery

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Tổng hợp từ đầu vào của Project Owner; có các điểm cần xác nhận ranh giới MVP/Future Scope tại [OPEN_QUESTIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/OPEN_QUESTIONS.md))

---

## 1. Product Positioning `[Confirmed]`

- **Định vị:** Internal Real Estate Management Platform (Nền tảng quản lý bất động sản nội bộ).
- **Hai nghiệp vụ kinh doanh trọng tâm (Product Vision):**
  1. Property Source Management (Quản lý nguồn hàng bất động sản).
  2. Marketing Operations (Vận hành marketing bất động sản).
- **Vai trò của CRM:** Nghiệp vụ hỗ trợ và kết nối hoạt động kinh doanh giữa nguồn hàng và khách hàng.

> **Lưu ý nhất quán:** Trong lộ trình triển khai (Development Strategy), MVP thực dụng ưu tiên **Property Management** và **CRM cơ bản** trước; **Marketing Operations** và **Transaction Management** thuộc các giai đoạn mở rộng (Future Scope).

---

## 2. Property Management `[Confirmed]`

- **Thu thập dữ liệu (Data Collection):** Hỗ trợ nhập thủ công, nhập từ file Excel/CSV và Website Crawler.
- **Website Crawler:** Hỗ trợ nhập URL thủ công và quét tự động theo bộ lọc nếu khả thi.
- **Phát hiện trùng lặp (Duplicate Detection):**
  - Có cơ chế phát hiện BĐS trùng lặp.
  - Tự động gộp khi độ tin cậy rất cao.
  - Trường hợp chưa chắc chắn phải đưa về trạng thái chờ người dùng xác nhận.
- **Cấu trúc dữ liệu BĐS:** Bao gồm các trường cố định (Fixed Fields), Ghi chú (Notes) và Trường tùy chỉnh (Custom Fields).
- **Xác minh dữ liệu (Verification):** Hỗ trợ xác minh tổng thể hồ sơ BĐS và xác minh theo từng nhóm thông tin.
- **Lịch sử thay đổi:** Lưu vết các thay đổi quan trọng của hồ sơ BĐS.
- **Quản lý nguồn (Source Management):** Có quản lý Source Profile (độ tin cậy, lịch sử thu thập).
- **Giám sát thay đổi định kỳ:** Crawler định kỳ phát hiện thay đổi và tạo cảnh báo; **không** tự động kết luận trạng thái thực tế của BĐS.

---

## 3. Marketing Operations `[Confirmed — Future Scope]`

- AI hỗ trợ tạo nội dung; người dùng kiểm tra và chỉnh sửa trước khi sử dụng.
- Hỗ trợ tạo nội dung cho một BĐS hoặc nhiều BĐS.
- Tự động lưu bài viết.
- Người dùng sao chép nội dung và tự đăng lên các nền tảng bên ngoài.
- Quản lý trạng thái bài viết: `Draft` → `Ready` → `Published` → `Archived`.
- Có **Property Media** và **Media Library**.
- Có **Template** tùy chỉnh.
- Có **AI Content QA** (kiểm tra chất lượng nội dung).
- Ghi nhận URL bài đăng, nền tảng, ngày đăng và số liệu tương tác thủ công.
- Có **Marketing Analytics** để so sánh hiệu quả giữa các bài đăng/kênh.

---

## 4. Customer CRM `[Confirmed]`

- Quản lý hồ sơ khách hàng đầy đủ.
- Lưu trữ: nhu cầu khách hàng, lịch sử tương tác, BĐS đã giới thiệu, lịch hẹn và task.
- Nguồn khách hàng: nhập thủ công, Excel/CSV và từ các nền tảng.
- **Customer Pipeline:**
  `New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won` / `Lost`
- Có **Property Matching** tự động tìm BĐS phù hợp với nhu cầu khách.
- Có lịch sử giới thiệu BĐS, lịch sử xem nhà và phản hồi của khách hàng.
- **Quan hệ nhiều–nhiều (N–N):** Một khách hàng có thể quan tâm nhiều BĐS; một BĐS có thể được giới thiệu cho nhiều khách hàng.

---

## 5. Transaction Management `[Confirmed — Future Scope]`

- Quản lý giao dịch mua, bán và thuê.
- Theo dõi đầy đủ các giai đoạn: thương lượng, đặt cọc, hợp đồng, thanh toán và bàn giao.
- Quản lý chi phí, doanh thu và lợi nhuận.
- Hỗ trợ tính hoa hồng theo **số tiền cố định** hoặc **tỷ lệ phần trăm**.
- Theo dõi trạng thái hoa hồng: dự kiến, đã thanh toán và còn phải thanh toán.

---

## 6. Documents `[Confirmed — Cần xác nhận phạm vi MVP]`

- Quản lý tài liệu tập trung.
- Hỗ trợ phân loại, tìm kiếm, xem trước (preview), ghi chú và quản lý phiên bản.
- Một tài liệu có thể được tham chiếu từ nhiều hồ sơ khác nhau (ví dụ: BĐS, khách hàng, giao dịch).

---

## 7. Dashboard & Notification `[Confirmed]`

- **Dashboard:** Tổng hợp thông tin Property, Marketing và CRM *(trong MVP chỉ hiển thị phạm vi có trong MVP: Property & CRM)*.
- Ưu tiên **Action Center** (tập trung các việc cần xử lý ngay).
- Có **Notification Center**.
- Có nhắc việc theo thời hạn.

---

## 8. User & Security `[Confirmed]`

- Một tài khoản quản lý duy nhất (Single-user).
- Không cần phân quyền phức tạp (No complex RBAC).
- Vẫn bắt buộc có cơ chế xác thực (Authentication) và bảo vệ dữ liệu.

---

## 9. Integrations `[Confirmed]`

- Ưu tiên các công cụ, dịch vụ và API miễn phí.
- Hỗ trợ: Excel/CSV, website công khai, Public API và nguồn dữ liệu riêng.
- Có thể tích hợp Google Maps, Google Drive, AI API và các nền tảng khác nếu phù hợp.
- Tích hợp Facebook và Zalo phụ thuộc vào API, quyền truy cập và chính sách nền tảng (không cam kết cứng).
- Không mặc định mọi nguồn website đều có thể crawler.

---

## 10. Operation `[Confirmed]`

- **Local-first:** Ưu tiên vận hành trên máy tính cá nhân.
- Hỗ trợ sao lưu (Backup) **tự động** và **thủ công**.
- Có khả năng khôi phục dữ liệu (Restore).
- Ưu tiên hàng đầu là bảo vệ an toàn dữ liệu.

---

## 11. Design `[Confirmed]`

- **Phong cách:** Professional Workspace — Hybrid Minimal + Data-rich.
- **Sản phẩm tham khảo:** Attio, Linear, Notion, HubSpot.
- **Thiết bị:** Desktop-first, có responsive.
- **Ngôn ngữ:** Tiếng Việt mặc định, hỗ trợ đa ngôn ngữ.
- **Định dạng:** Tiền tệ VND và định dạng dữ liệu theo chuẩn Việt Nam (ngày/tháng/năm, số điện thoại, địa chỉ, diện tích m²).

---

## 12. Development Strategy `[Confirmed]`

- Triển khai **MVP theo từng giai đoạn**.
- **Phương án MVP được chọn:** **B — MVP thực dụng**.
- **Ưu tiên giai đoạn đầu:** Property Management và CRM cơ bản.
- **Giai đoạn mở rộng (Future Scope):** Marketing Operations và Transaction Management.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Tổng hợp toàn bộ quyết định Product Discovery từ Project Owner. |

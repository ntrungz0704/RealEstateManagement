# MVP SCOPE — Phạm vi triển khai MVP (Phương án B: MVP thực dụng)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Một số chi tiết ranh giới đang chờ xác nhận tại [OPEN_QUESTIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/OPEN_QUESTIONS.md))

---

## 1. Chiến lược phát triển `[Confirmed]`

- **Phương án được chọn:** **B — MVP thực dụng**.
- **Mục tiêu MVP:** Giải quyết triệt để bài toán cốt lõi hằng ngày của người quản lý BĐS: thu thập & quản lý nguồn hàng BĐS, tìm kiếm nhanh, quản lý khách hàng & ghép nối BĐS phù hợp, lưu lịch sử tư vấn và bảo vệ an toàn dữ liệu trên máy cá nhân.
- **Nguyên tắc kiểm soát phạm vi:** Mọi tính năng ngoài danh sách MVP được phân loại rõ vào **Future Scope** và không triển khai trong giai đoạn 1.

---

## 2. Danh sách Module trong MVP (In-Scope) `[Confirmed]`

| STT | Module | Phạm vi chức năng trong MVP | Ghi chú / Điểm cần làm rõ |
|---|---|---|---|
| 1 | **Property Management** | Quản lý hồ sơ BĐS (trường cố định, Notes, Custom Fields), quản lý trạng thái, xác minh tổng thể & theo nhóm thông tin, lịch sử thay đổi quan trọng, phát hiện trùng lặp (Duplicate Detection). | Cần chốt ảnh/tài liệu đính kèm cơ bản (OQ-02) và tiêu chí tự động gộp (OQ-07). |
| 2 | **Data Collection** | Nhập thủ công, nhập từ Excel/CSV, Website Crawler (nhập URL thủ công và quét tự động theo bộ lọc nếu khả thi; quét định kỳ phát hiện thay đổi & tạo cảnh báo). | Phụ thuộc khả năng kỹ thuật & chính sách từng nguồn (OQ-08). |
| 3 | **Source Management** | Quản lý Source Profile, đánh giá độ tin cậy của nguồn, lưu lịch sử thu thập dữ liệu. | — |
| 4 | **Property Search** | Tìm kiếm nâng cao, bộ lọc đa tiêu chí, tìm kiếm ngôn ngữ tự nhiên (Natural Language Search). | Cần chốt cơ chế Natural Language Search cục bộ hay AI API (OQ-06). |
| 5 | **Customer CRM** | Quản lý hồ sơ khách hàng, nhu cầu khách hàng, nguồn khách (nhập thủ công, Excel/CSV, ghi nhận nguồn nền tảng). | Cần chốt phạm vi Pipeline 7 bước, Lịch hẹn & Task trong MVP (OQ-01). |
| 6 | **Property Matching** | Tự động tìm và gợi ý BĐS phù hợp với nhu cầu của khách hàng. | — |
| 7 | **Property Recommendation** | Quản lý danh sách BĐS đã giới thiệu cho khách hàng, lưu lịch sử phản hồi (hỗ trợ quan hệ N–N giữa khách và BĐS). | — |
| 8 | **Interaction History** | Lưu lịch sử liên hệ, trao đổi và tương tác với khách hàng. | — |
| 9 | **Shortlist** | Đánh dấu yêu thích, tạo danh sách BĐS quan tâm và so sánh các BĐS. | — |
| 10 | **Dashboard** *(Mức cơ bản)* | Tổng quan nguồn hàng, khách hàng và công việc cần xử lý (Action Center ở mức hỗ trợ vận hành cần thiết; chưa gồm Marketing). | Chỉ triển khai ở mức hỗ trợ vận hành cần thiết. |
| 11 | **Notification** *(Mức cơ bản)* | Thông báo hệ thống (cảnh báo crawler/trùng lặp) và nhắc việc cơ bản theo thời hạn. | Chỉ triển khai ở mức hỗ trợ vận hành cần thiết. |
| 12 | **Backup & Security** *(Cốt lõi)* | Sao lưu (tự động & thủ công), khôi phục dữ liệu, xác thực tài khoản quản lý đơn lẻ và bảo vệ dữ liệu local-first. | Cần chốt tần suất & nơi lưu backup tự động (OQ-10). |

---

## 3. Danh sách Tính năng Ngoài phạm vi MVP (Future Scope) `[Confirmed]`

Các module và tính năng sau **không nằm trong MVP giai đoạn 1**, sẽ được triển khai ở các giai đoạn mở rộng:

### Giai đoạn mở rộng — Marketing Operations
- AI hỗ trợ tạo nội dung (1 BĐS hoặc nhiều BĐS) và AI Content QA.
- Tự động lưu bài viết, quản lý trạng thái (`Draft`, `Ready`, `Published`, `Archived`).
- Template nội dung tùy chỉnh.
- Property Media nâng cao & Media Library tập trung.
- Ghi nhận URL bài đăng, nền tảng, ngày đăng, số liệu tương tác thủ công.
- Marketing Analytics so sánh hiệu quả.
- Dashboard tổng hợp chỉ số Marketing.

### Giai đoạn mở rộng — Transaction Management
- Quản lý giao dịch mua, bán, thuê (thương lượng, đặt cọc, hợp đồng, thanh toán, bàn giao).
- Quản lý chi phí, doanh thu và lợi nhuận.
- Tính hoa hồng (số tiền cố định hoặc %) và theo dõi hoa hồng dự kiến / đã thanh toán / còn phải thanh toán.

### Giai đoạn mở rộng — Documents & Tích hợp nâng cao
- Hệ thống quản lý tài liệu tập trung đầy đủ (phân loại, tìm kiếm, xem trước, ghi chú, quản lý phiên bản, tham chiếu chéo nhiều hồ sơ) *(chờ xác nhận mức độ tối thiểu trong MVP tại OQ-02)*.
- Tích hợp sâu với nền tảng bên ngoài (Google Maps, Google Drive, Facebook, Zalo, AI API nâng cao) tùy theo nhu cầu thực tế và chính sách nền tảng.
- Đa ngôn ngữ hoàn chỉnh (nếu MVP chỉ triển khai tiếng Việt — chờ xác nhận tại OQ-04).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Chốt cấu trúc phạm vi MVP thực dụng (Phương án B) và phân tách Future Scope. |

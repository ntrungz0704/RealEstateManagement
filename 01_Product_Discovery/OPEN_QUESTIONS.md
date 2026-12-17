# OPEN QUESTIONS — Các câu hỏi mở & Điểm cần Project Owner quyết định

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Open (Chờ Project Owner phản hồi trước khi chốt PRD)

---

## 1. Mâu thuẫn & Ranh giới cần chốt (Conflicts & Scope Boundaries)

### OQ-01: Ranh giới các tính năng CRM trong MVP so với Future Scope `[High Priority]`
- **Vấn đề:** Trong `DISCOVERY_DECISIONS.md`, CRM bao gồm: *lịch hẹn (Appointments)*, *task*, *Customer Pipeline 7 bước*, và *nguồn khách từ các nền tảng (Facebook/Zalo/Web)*. Tuy nhiên, chiến lược MVP chọn *"CRM cơ bản"*.
- **Cần quyết định:**
  1. **Customer Pipeline 7 bước** (`New` → `Won/Lost`) có nằm trong MVP không?
  2. **Lịch hẹn xem nhà & Task nhắc việc** có nằm trong MVP không, hay chỉ dừng ở Interaction History + Notification cơ bản?
  3. **Nguồn khách từ các nền tảng** trong MVP chỉ là trường ghi nhận nguồn (tag/dropdown) hay cần đồng bộ/import tự động?

### OQ-02: Phạm vi Documents & Property Media trong MVP `[High Priority]`
- **Vấn đề:** `Documents` (quản lý tài liệu tập trung, xem trước, phiên bản) và `Property Media / Media Library` được chốt trong Product Decisions nhưng không nằm trong danh sách 12 module MVP.
- **Cần quyết định:** Trong MVP, hồ sơ BĐS có cần tính năng **đính kèm ảnh & tài liệu cơ bản** (upload/xem ảnh BĐS, sổ đỏ/pháp lý) không, hay dời toàn bộ sang Future Scope?

### OQ-03: Đồng bộ mô tả Product Positioning giữa PROJECT_OVERVIEW và DISCOVERY_DECISIONS `[Medium Priority]`
- **Vấn đề:** `PROJECT_OVERVIEW.md` ghi Marketing Operations thuộc tầm nhìn dài hạn, trong khi Product Positioning ghi 2 nghiệp vụ trọng tâm là Property Source Management & Marketing Operations (nhưng Development Strategy vẫn xếp Marketing vào giai đoạn mở rộng).
- **Đề xuất:** Giữ nguyên hiểu biết thống nhất: *Marketing Operations là trụ cột dài hạn của sản phẩm, không nằm trong MVP giai đoạn 1*. Xác nhận để đồng bộ câu chữ nếu cần.

### OQ-04: Hỗ trợ đa ngôn ngữ trong MVP `[Low Priority]`
- **Vấn đề:** Design chốt *"Tiếng Việt mặc định, hỗ trợ đa ngôn ngữ"*.
- **Cần quyết định:** Trong MVP chỉ cần **chuẩn bị cấu trúc i18n sẵn sàng mở rộng** (hiển thị 100% tiếng Việt) hay cần có nút chuyển đổi song ngữ (Việt/Anh) ngay trong MVP?

---

## 2. Câu hỏi nghiệp vụ & Kỹ thuật cần làm rõ cho PRD

### OQ-05: Loại hình giao dịch & phân khúc BĐS
- Hệ thống quản lý BĐS **Bán**, **Cho thuê**, hay **cả hai** ngay trong MVP?
- Các loại hình BĐS chính cần hỗ trợ sẵn (nhà phố, căn hộ chung cư, đất nền, biệt thự, mặt bằng kinh doanh...)?

### OQ-06: Cơ chế Tìm kiếm ngôn ngữ tự nhiên (Natural Language Search) trong MVP
- Trong MVP, tìm kiếm ngôn ngữ tự nhiên sẽ hoạt động theo hướng nào để phù hợp nguyên tắc **Free-first** & **Local-first**:
  - **Phương án A:** Phân tích từ khóa/quy tắc cục bộ (ví dụ: nhận diện quận, khoảng giá, số phòng ngủ từ câu nhập tiếng Việt, không cần AI API).
  - **Phương án B:** Tích hợp AI API miễn phí / Local LLM để chuyển câu hỏi thành bộ lọc truy vấn.

### OQ-07: Tiêu chí phát hiện trùng lặp (Duplicate Detection) & Tự động gộp
- Những trường thông tin nào dùng để xác định 2 BĐS trùng nhau (ví dụ: địa chỉ + diện tích + giá + số điện thoại nguồn)?
- Ngưỡng "độ tin cậy rất cao" để tự động gộp cần được định nghĩa ở mức nào (hay ưu tiên luôn hiển thị cảnh báo để người dùng duyệt trong MVP để tránh mất dữ liệu)?

### OQ-08: Nguồn dữ liệu mục tiêu cho Website Crawler trong MVP
- Danh sách các website/nguồn mục tiêu cụ thể mà người dùng muốn crawl trong MVP là gì?
- Mức độ kỳ vọng của "nhập URL thủ công" và "quét tự động theo bộ lọc" trong MVP (vì phụ thuộc vào cấu trúc và chính sách từng website).

### OQ-09: Quy trình & trạng thái xác minh BĐS
- Các trạng thái vòng đời của một BĐS (ví dụ: `Mới thu thập`, `Đang xác minh`, `Đang bán/cho thuê`, `Tạm ngưng`, `Đã giao dịch`, `Không khả dụng`) là gì?
- Các nhóm thông tin cần xác minh riêng (ví dụ: Pháp lý, Giá, Hiện trạng/Diện tích, Thông tin chủ/nguồn) gồm những nhóm nào?

### OQ-10: Cơ chế Sao lưu (Backup) & Xác thực (Authentication)
- **Backup tự động:** Tần suất mong muốn (hàng ngày, hàng tuần, hay khi đóng ứng dụng) và nơi lưu trữ (thư mục cục bộ trên máy tính, hay có đồng bộ Google Drive)?
- **Authentication:** Với ứng dụng Single-user Local-first, cơ chế đăng nhập mong muốn là tài khoản + mật khẩu cục bộ thông thường hay có yêu cầu đặc biệt nào khác?

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Khởi tạo danh sách câu hỏi mở và các điểm cần làm rõ từ Product Discovery. |

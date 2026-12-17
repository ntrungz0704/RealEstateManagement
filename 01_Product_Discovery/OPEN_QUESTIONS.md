# OPEN QUESTIONS — Trạng thái Câu hỏi mở & Quyết định đã chốt

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Consolidated (Toàn bộ `OQ-01`–`OQ-10` và `OQ-MATCH-01/02` đã được Project Owner chốt `RESOLVED`; giữ lại các câu hỏi kỹ thuật cần định nghĩa trước khi triển khai)

---

## 1. Các câu hỏi Product Discovery đã được giải quyết (`RESOLVED`)

| Mã | Chủ đề | Trạng thái | Quyết định đã chốt & Hệ quả |
|---|---|---|---|
| **OQ-01** | **Ranh giới CRM trong MVP** | `RESOLVED` | **MVP bao gồm:** Customer Pipeline 7 bước (cập nhật thủ công), `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản, `Interaction History`, nguồn khách nhập thủ công (dropdown/tag). **Loại khỏi MVP:** Tích hợp Facebook/Zalo, Calendar nâng cao, Automation nâng cao. |
| **OQ-02** | **Documents & Property Media trong MVP** | `RESOLVED` | **MVP bao gồm:** Nhiều ảnh BĐS, xem ảnh trong hồ sơ BĐS, upload PDF & tài liệu cơ bản, phân loại ảnh/tài liệu, lưu file trong thư mục cục bộ tách biệt và lưu metadata/tham chiếu trong SQLite (không lưu binary trực tiếp trong SQLite). **Future:** Media Library nâng cao, Versioning, Sharing. |
| **OQ-03** | **Định vị Marketing Operations** | `RESOLVED` | **Product Vision** giữ nguyên 2 trụ cột dài hạn: *Property Source Management* & *Marketing Operations*. **Phạm vi phát triển hiện tại:** Hoàn thiện *Property Source Management + CRM Core* trước; Marketing phát triển ở giai đoạn kế tiếp. |
| **OQ-04** | **Đa ngôn ngữ (i18n)** | `RESOLVED` | **MVP:** Giao diện 100% tiếng Việt, chuẩn bị sẵn kiến trúc i18n/translation keys, **không** có nút chuyển ngôn ngữ. **Future:** Hỗ trợ tiếng Anh. |
| **OQ-05** | **Loại hình giao dịch & Phân khúc BĐS** | `RESOLVED` | Hỗ trợ cả **`SALE`** và **`RENT`**. 12 loại hình BĐS mặc định (Nhà ở: 5, Đất: 3, Thương mại: 2, Công nghiệp: 1, Khác: 1) phải mở rộng được qua dữ liệu/cấu hình (không hardcode). Giá bán/thuê, Search và Matching tôn trọng ngữ cảnh `TransactionType`. |
| **OQ-06** | **Natural Language Search trong MVP** | `RESOLVED` | Dùng **Local Vietnamese rule-based parser** (không AI API, không Local LLM). Luồng 4 bước: Nhập câu tiếng Việt → Parser chuyển thành bộ lọc có cấu trúc → Người dùng xem & xác nhận bộ lọc → Thực thi tìm kiếm. Kiến trúc cho phép thay thế/mở rộng bằng AI sau này. |
| **OQ-07** | **Duplicate Detection** | `RESOLVED` | 3 mức: **High** (tự động gộp), **Medium** (cảnh báo & chờ người dùng xác nhận), **Low** (giữ riêng). Bảo toàn mọi `SourceRecord`, lưu lịch sử gộp, hỗ trợ **Undo Merge**, không ghi đè dữ liệu đã xác minh bằng dữ liệu crawler chưa xác minh. Xem xét đa trường (địa chỉ, đặc điểm, giá, nguồn/liên hệ, URL, tiêu đề, mô tả); giá không phải tiêu chí duy nhất. |
| **OQ-08** | **Website Crawler trong MVP** | `RESOLVED` | Kiến trúc crawler local-first nâng cao: đa website qua từng adapter riêng, nhập URL thủ công, crawl trang danh sách nơi được phép, quét định kỳ, phát hiện thay đổi & thông báo, lịch sử job & theo dõi lỗi, xử lý hàng đợi (queue), giới hạn concurrency/tài nguyên, tạm dừng/tiếp tục/hủy job, cấu hình trạng thái từng website. Tuân thủ nghiêm ToS, không vượt CAPTCHA/anti-bot, không tự kết luận đã bán, không ghi đè dữ liệu đã xác minh. |
| **OQ-09** | **Property Availability & Verification Status** | `RESOLVED` | Tách thành **2 chiều độc lập**: **Property Availability** (6 trạng thái: *Mới thu thập, Đang bán, Đang cho thuê, Tạm ngưng, Đã giao dịch, Không khả dụng*) và **Verification Status** (4 trạng thái: *Chưa xác minh, Đang xác minh, Đã xác minh, Cần xác minh lại*) cùng **6 nhóm xác minh** (*Địa chỉ/vị trí, Giá bán/thuê, Diện tích/đặc điểm, Pháp lý, Ảnh/hiện trạng, Chủ/nguồn*). |
| **OQ-10** | **Backup & Authentication** | `RESOLVED` | **Backup MVP:** Tự động hàng ngày, Backup thủ công ngay, chọn thư mục cục bộ, chính sách lưu giữ (retention) & tự động dọn bản cũ, Restore có kiểm tra toàn vẹn (không có Google Drive ở MVP). **Auth MVP:** 1 tài khoản username/password cục bộ, không Google login, không multi-user, băm mật khẩu an toàn (không plaintext). |
| **OQ-MATCH-01** | **Chấm điểm Matching** | `RESOLVED` | **NO SCORING IN MVP.** Loại bỏ hoàn toàn điểm %, trọng số 35/30/20/15, ngưỡng 70/40. Dùng **lọc theo điều kiện (condition-based filtering)** dựa trên `CustomerRequirement` và giải thích điều kiện khớp minh bạch. |
| **OQ-MATCH-02** | **Biên độ vượt ngân sách (Over-Budget Tolerance)** | `RESOLVED` | Áp dụng quy tắc lọc/biên độ (không phải chấm điểm): Trong ngân sách = **Normal Match**; Vượt tối đa `<= 10%` hoặc `> 10%` đến `<= 20%` = **Near Match**; Vượt `> 20%` = loại khỏi Near Match mặc định. Hiển thị rõ giá thực tế & chênh lệch ngân sách theo ngữ cảnh `SALE`/`RENT`. |
| **OQ-PBI02-01** | **Client-side Routing (`PBI-002`)** | `RESOLVED` | **APPROVED — Option A:** Sử dụng `react-router-dom` cho định tuyến ứng dụng (hỗ trợ URL trực tiếp, Back/Forward, nested routes, route params). Không tự viết state/hash router, không thêm thư viện routing khác. |
| **OQ-PBI02-02** | **Sidebar Items chưa có PBI (`PBI-002`)** | `RESOLVED` | **APPROVED — Option A:** Dùng **Placeholder Workspace pages**. Giữ đủ 7 mục Sidebar MVP, mỗi trang Placeholder có tiêu đề tiếng Việt, Breadcrumb và giải thích rõ module nghiệp vụ chưa triển khai; không bịa dữ liệu hay triển khai Dashboard/Property/CRM/Notification trong PBI-002. |

---

## 2. Câu hỏi kỹ thuật còn mở cần định nghĩa trước khi viết code `[Open Question]`

1. **`TQ-01` (Ngưỡng & công thức Duplicate Detection):** `OQ-07` đã chốt 3 mức `High / Medium / Low` nhưng **không tự bịa** công thức hay ngưỡng định lượng chính xác; cần định nghĩa và kiểm chứng bộ quy tắc so khớp chi tiết trước khi triển khai `PBI-010`.
2. **`TQ-02` (Danh sách website adapter đầu tiên cho Crawler):** Đánh giá tính khả thi kỹ thuật và Terms of Service cụ thể cho từng website mục tiêu mà Project Owner muốn bật adapter trong Wave 2 (`OQ-08`).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.1 | 2026-12-17 | Ghi nhận quyết định `APPROVED — Option A` cho `OQ-PBI02-01` (`react-router-dom`) và `OQ-PBI02-02` (Placeholder Workspace pages); giữ nguyên `TQ-01` & `TQ-02` ở trạng thái mở. |
| v2.0 | 2026-12-17 | Đánh dấu `RESOLVED` toàn bộ `OQ-01`–`OQ-10` và `OQ-MATCH-01/02` theo quyết định của Project Owner; ghi nhận 2 câu hỏi kỹ thuật còn mở (`TQ-01`, `TQ-02`). |
| v1.0 | 2026-12-17 | Khởi tạo danh sách câu hỏi mở từ Product Discovery. |

# MVP SCOPE — Phạm vi triển khai MVP (Finalized — Phương án B: MVP thực dụng)

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đã chốt toàn bộ ranh giới theo `OQ-01`–`OQ-10` và `OQ-MATCH-01/02`)

---

## 1. Chiến lược phát triển `[Confirmed — OQ-03]`
- **Product Vision:** Hai trụ cột dài hạn là **Property Source Management** và **Marketing Operations**.
- **Ưu tiên hiện tại (Core MVP — Phương án B):** Hoàn thiện **Property Source Management + CRM Core** trước. **Marketing Operations** và **Transaction Management** phát triển ở giai đoạn kế tiếp.

---

## 2. Danh sách Module trong MVP (In-Scope) `[Confirmed]`

| STT | Module | Phạm vi chức năng đã chốt trong MVP |
|---|---|---|
| 1 | **Property Management & Media** | Hồ sơ BĐS (`SALE`/`RENT`, 12 loại hình mở rộng qua cấu hình, trường cố định, Notes, Custom Fields), 2 chiều trạng thái độc lập (**6 Availability** + **4 Verification** & **6 nhóm xác minh**), lịch sử thay đổi, **ảnh BĐS & upload PDF/tài liệu cơ bản có phân loại** (lưu file cục bộ + metadata SQLite). |
| 2 | **Data Collection & Crawler** | Nhập thủ công, Import Excel/CSV, **Website Crawler local-first nâng cao** (đa website qua adapter, URL thủ công, trang danh sách nơi được phép, quét định kỳ, queue, concurrency/resource limits, pause/resume/cancel, cảnh báo thay đổi — tuân thủ ToS), **Duplicate Detection** (High auto-merge / Medium confirm / Low separate + **Undo Merge**, không ghi đè dữ liệu đã xác minh). |
| 3 | **Source Management** | Quản lý Source Profile, độ tin cậy, cấu hình trạng thái từng website crawler, lịch sử thu thập & theo dõi lỗi. |
| 4 | **Property Search** | Tìm kiếm nâng cao, bộ lọc đa tiêu chí (tôn trọng `SALE`/`RENT`), **Natural Language Search** bằng **Local Vietnamese rule-based parser** theo luồng 4 bước (nhập → phân tích bộ lọc → xác nhận → tìm kiếm). |
| 5 | **Customer CRM** | Hồ sơ khách hàng, nhu cầu (`CustomerRequirement`), nguồn khách thủ công (dropdown/tag) & Excel/CSV, **Customer Pipeline 7 bước** (cập nhật thủ công), **ViewingAppointment cơ bản**, **Task & Reminder cơ bản**. |
| 6 | **Property Matching** | **Lọc theo điều kiện (Condition-based filtering — NO SCORING)** theo `CustomerRequirement` + **Over-Budget Tolerance** (`<= 10%` và `> 10%–20%` = Near Match, `> 20%` loại mặc định), hiển thị rõ giá & chênh lệch, giải thích điều kiện khớp minh bạch. |
| 7 | **Property Recommendation** | Quản lý BĐS đã giới thiệu (quan hệ N–N), lịch sử xem nhà & phản hồi. |
| 8 | **Interaction History** | Lưu lịch sử liên hệ và tương tác theo dòng thời gian. |
| 9 | **Shortlist** | Yêu thích, danh sách Shortlist & so sánh song song BĐS. |
| 10 | **Dashboard** *(Cơ bản)* | Tổng quan nguồn hàng, khách hàng và Action Center (nhắc việc/task đến hạn, trùng lặp chờ duyệt, cảnh báo crawler). |
| 11 | **Notification** *(Cơ bản)* | Notification Center hiển thị cảnh báo hệ thống & nhắc việc theo thời hạn. |
| 12 | **Backup & Security** | **Backup tự động hàng ngày**, Backup thủ công ngay, chọn thư mục cục bộ, retention & tự động dọn bản cũ, Restore có kiểm tra toàn vẹn; **1 tài khoản username/password cục bộ** (băm mật khẩu an toàn). |

---

## 3. Ngoài phạm vi MVP (Future Scope) `[Confirmed]`
- **Marketing Operations:** AI tạo nội dung, Templates, AI Content QA, Media Library nâng cao, vòng đời bài viết, ghi nhận tương tác thủ công, Marketing Analytics.
- **Transaction Management:** Giao dịch mua/bán/thuê, chi phí/doanh thu/lợi nhuận & hoa hồng.
- **Documents nâng cao:** Versioning, Sharing, tham chiếu đa hồ sơ.
- **CRM nâng cao:** Tích hợp Facebook/Zalo, Calendar nâng cao, Automation nâng cao.
- **Khác:** Chuyển đổi ngôn ngữ tiếng Anh (MVP chỉ chuẩn bị kiến trúc i18n, UI 100% tiếng Việt), Google Drive Backup, AI API / Local LLM, Google Maps / OpenStreetMap.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.0 | 2026-12-17 | Chốt hoàn chỉnh phạm vi MVP và Future Scope theo toàn bộ quyết định `OQ-01`–`OQ-10` và `OQ-MATCH-01/02`. |
| v1.0 | 2026-12-17 | Bản chốt phạm vi MVP ban đầu. |

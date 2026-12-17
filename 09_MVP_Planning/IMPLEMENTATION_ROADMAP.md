# IMPLEMENTATION ROADMAP & RISK REGISTER

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Phân chia theo Wave dựa trên phụ thuộc kỹ thuật và giá trị nghiệp vụ; không ước lượng ngày/tuần khi chưa chốt Tech Stack)

---

## 1. Implementation Roadmap (Lộ trình triển khai theo Wave)

### Wave 1 — Foundation, Auth & Property Core
- **Objective:** Dựng khung ứng dụng Local-first an toàn và cho phép quản lý kho BĐS & nguồn hàng thủ công ngay từ đầu.
- **Included Features:** `PBI-001` (Auth), `PBI-002` (App Shell & Navigation), `PBI-003` (Source Management), `PBI-004` (Property CRUD & Custom Fields), `PBI-005` (Verification), `PBI-006` (Change History).
- **Dependencies:** Chốt các câu hỏi mở về trạng thái/loại hình BĐS (`OQ-05`, `OQ-09`) và chốt Tech Stack (Bước 11).
- **Deliverables:** Ứng dụng chạy cục bộ có đăng nhập, quản lý được Source Profile và hồ sơ BĐS đầy đủ (xác minh + lịch sử).
- **Definition of Done:** Đạt `AC-001` đến `AC-006`; vượt qua Unit Tests & Data Validation Tests cho Property/Source.

### Wave 2 — Search, Shortlist & Data Collection
- **Objective:** Tăng tốc nạp dữ liệu hàng loạt, kiểm soát trùng lặp và tối ưu khả năng tìm kiếm/so sánh nguồn hàng.
- **Included Features:** `PBI-007` (Advanced Search & Filter), `PBI-008` (Natural Language Search), `PBI-009` (Excel/CSV Import), `PBI-010` (Duplicate Detection & Merge), `PBI-011` (Website Crawler & Periodic Alert), `PBI-012` (Shortlist & Comparison).
- **Dependencies:** Hoàn thành Wave 1; chốt cơ chế Natural Language Search (`OQ-06`), ngưỡng Duplicate (`OQ-07`) và danh sách nguồn Crawler (`OQ-08`).
- **Deliverables:** Nhập được Excel/CSV, xử lý trùng lặp an toàn, crawl được nguồn khả thi, tìm kiếm tự nhiên và so sánh BĐS.
- **Definition of Done:** Đạt `AC-007` đến `AC-012`; vượt qua bộ Import Tests và kiểm thử xử lý lỗi Crawler (không làm sập app).

### Wave 3 — Customer CRM, Matching & Recommendation
- **Objective:** Kết nối nguồn hàng với nhu cầu khách hàng, tự động ghép nối và lưu vết toàn bộ quá trình tư vấn.
- **Included Features:** `PBI-013` (Customer CRUD & Import), `PBI-014` (Customer Requirements), `PBI-015` (Property Matching & Explanation), `PBI-016` (Property Recommendation N–N), `PBI-017` (Interaction History & Reminder).
- **Dependencies:** Hoàn thành Wave 1 & `PBI-007` (Wave 2); chốt ranh giới Pipeline/Lịch hẹn (`OQ-01`) và trọng số Matching (`OQ-MATCH-01`).
- **Deliverables:** Luồng CRM khép kín từ tiếp nhận khách → Matching có giải thích → Giới thiệu → Ghi nhận tương tác & nhắc việc.
- **Definition of Done:** Đạt `AC-013` đến `AC-017`; vượt qua Unit Tests thuật toán Matching và E2E Test luồng khách hàng.

### Wave 4 — Operational Readiness (Dashboard, Notification, Backup & UX Polish)
- **Objective:** Hoàn thiện vận hành hằng ngày và đảm bảo an toàn dữ liệu tuyệt đối trước khi đưa vào sử dụng chính thức.
- **Included Features:** `PBI-018` (Dashboard Action Center & Notification Center), `PBI-019` (Backup & Restore).
- **Dependencies:** Hoàn thành Wave 1–3; chốt tần suất & nơi lưu Backup (`OQ-10`).
- **Deliverables:** Phiên bản **MVP hoàn chỉnh** sẵn sàng vận hành hằng ngày trên máy cá nhân.
- **Definition of Done:** Đạt `AC-018`, `AC-019`; vượt qua Backup/Restore Tests (kể cả kịch bản file hỏng) và UX Validation với Project Owner.

### Post-MVP Expansion Waves `[Future Scope]`
- **Wave 5 (Future):** Marketing Operations (`PBI-F01`).
- **Wave 6 (Future):** Transaction Management (`PBI-F02`) & Document Management tập trung (`PBI-F03`).

---

## 2. Risk Register (Sổ đăng ký rủi ro)

| Mã | Nhóm rủi ro | Mô tả rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|---|---|
| **RSK-01** | **Technical** | Natural Language Search tiếng Việt phức tạp hoặc phụ thuộc AI API có phí/giới hạn. | Trung bình | Ưu tiên bộ phân tích quy tắc/từ khóa tiếng Việt cục bộ ở MVP + fallback full-text search; tách thành module để dễ gắn AI sau. |
| **RSK-02** | **Integration** | Website nguồn thay đổi cấu trúc HTML, bật CAPTCHA hoặc chặn IP khiến Crawler lỗi. | Cao | Thiết kế Crawler dạng plugin tách biệt theo từng nguồn; lỗi crawler chỉ ghi log & cảnh báo, không ảnh hưởng dữ liệu cục bộ. |
| **RSK-03** | **Data** | Gộp nhầm 2 BĐS khác nhau khi chạy Duplicate Detection tự động gây mất dữ liệu. | Cao | Chỉ tự động gộp ở ngưỡng độ tin cậy rất cao; luôn giữ `SourceRecord.RawPayload` nguyên bản và ghi `PropertyHistory`; các ca nghi ngờ bắt buộc duyệt tay. |
| **RSK-04** | **Data** | Mất dữ liệu do hỏng ổ cứng máy cá nhân (Local-first). | Cao | Triển khai Backup tự động định kỳ + kiểm tra checksum + `PRE_RESTORE` snapshot; khuyến nghị người dùng lưu bản sao vào thư mục đồng bộ/ổ cứng ngoài. |
| **RSK-05** | **Business** | Scope Creep — đưa dần tính năng Marketing/Transaction vào MVP làm chậm tiến độ. | Trung bình | Tuân thủ nghiêm `MVP_SCOPE.md`; mọi đề xuất mới đều đưa vào Backlog Future Scope trừ khi Project Owner phê duyệt thay đổi chính thức. |
| **RSK-06** | **Security** | Lộ dữ liệu khách hàng/nguồn hàng khi có người khác dùng chung máy tính cá nhân. | Trung bình | Bắt buộc xác thực đăng nhập (`AUTH-001`), băm mật khẩu an toàn, tự động hết phiên (session timeout) khi không hoạt động. |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng lộ trình triển khai 4 Wave MVP (+ Post-MVP) và Risk Register 5 nhóm rủi ro. |

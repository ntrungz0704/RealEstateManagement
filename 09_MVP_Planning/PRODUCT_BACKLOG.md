# PRODUCT BACKLOG — Danh sách hạng mục triển khai (MVP & Future)

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed Scope (Đồng bộ `OQ-01`–`OQ-10`, `OQ-MATCH-01/02` và Approved Tech Stack; giữ ước lượng tương đối `S / M / L`)

---

## 1. Epic Breakdown (Phân nhóm theo Epic)

| Mã Epic | Tên Epic | Mục tiêu chính | Phạm vi |
|---|---|---|---|
| **EP-00** | **Foundation, Auth & Workspace** | Khung ứng dụng cục bộ, xác thực Single-user, Dashboard & Notification cơ bản. | MVP |
| **EP-01** | **Source Management** | Quản lý Source Profile, độ tin cậy và lịch sử thu thập. | MVP |
| **EP-02** | **Property Management** | Hồ sơ BĐS (trường cố định, Notes, Custom Fields), trạng thái, xác minh & lịch sử thay đổi. | MVP |
| **EP-03** | **Data Collection & Duplicate** | Import Excel/CSV, Website Crawler khả thi, quét định kỳ cảnh báo và Duplicate Detection. | MVP |
| **EP-04** | **Property Search** | Tìm kiếm nâng cao, bộ lọc đa tiêu chí và tìm kiếm ngôn ngữ tự nhiên tiếng Việt. | MVP |
| **EP-05** | **Shortlist** | Yêu thích, danh sách Shortlist và so sánh song song BĐS. | MVP |
| **EP-06** | **Customer CRM** | Hồ sơ khách hàng, nhu cầu, nguồn khách, Pipeline và lịch sử tương tác. | MVP |
| **EP-07** | **Property Matching** | Tự động ghép nối BĐS phù hợp nhu cầu khách kèm Match Explanation. | MVP |
| **EP-08** | **Property Recommendation** | Quản lý BĐS đã giới thiệu (N–N), lịch sử xem nhà và phản hồi khách hàng. | MVP |
| **EP-09** | **Backup & Recovery** | Sao lưu tự động/thủ công, kiểm tra toàn vẹn và khôi phục an toàn. | MVP |
| **EP-F1** | **Marketing Operations** | AI tạo nội dung, Template, QA, Media Library, Analytics. | Future |
| **EP-F2** | **Transaction Management** | Giao dịch mua/bán/thuê, chi phí/doanh thu/lợi nhuận & hoa hồng. | Future |
| **EP-F3** | **Document Management** | Kho tài liệu tập trung, xem trước, phiên bản & tham chiếu đa hồ sơ. | Future |

---

## 2. Product Backlog Items (Chi tiết MVP & Future)

| ID | Epic | Feature | Description | Priority | Dependencies | AC Ref | Complexity | Scope |
|---|---|---|---|---|---|---|---|---|
| **PBI-001** | `EP-00` | Single-user Auth | Thiết lập tài khoản lần đầu (`AUTH-002`), đăng nhập (`AUTH-001`), đổi mật khẩu (`SET-003`), băm mật khẩu an toàn. | P0 | — | `AC-001` | M | **MVP** |
| **PBI-002** | `EP-00` | App Shell & Navigation | Khung Sidebar 7 mục MVP, Topbar, Breadcrumb, Global Search (`Ctrl+K`), Quick Actions. | P0 | `PBI-001` | `AC-002` | M | **MVP** |
| **PBI-003** | `EP-01` | Source Profile CRUD | Tạo, sửa, lưu trữ Source Profile (`SRC-001/002/003`), chấm điểm tin cậy 1–5, xem BĐS & lịch sử theo nguồn. | P0 | `PBI-002` | `AC-003` | S | **MVP** |
| **PBI-004** | `EP-02` | Property CRUD, Media & Custom Fields | Quản lý hồ sơ BĐS (`SALE`/`RENT`, 12 loại hình cấu hình động, Custom Fields), 2 chiều trạng thái độc lập (`Availability` 6 trạng thái & `Verification` 4 trạng thái), upload nhiều ảnh & PDF/tài liệu cơ bản lưu cục bộ + metadata SQLite. | P0 | `PBI-003` | `AC-004` | L | **MVP** |
| **PBI-005** | `EP-02` | Property Verification | Xác minh 4 trạng thái độc lập & 6 nhóm xác minh chuẩn trên `PROP-002`, lưu `VerifiedAt`. | P0 | `PBI-004` | `AC-005` | M | **MVP** |
| **PBI-006** | `EP-02` | Property Change History | Tự động ghi lịch sử thay đổi quan trọng (giá, Availability, Verification, gộp trùng & Undo Merge) dạng append-only. | P0 | `PBI-004` | `AC-006` | S | **MVP** |
| **PBI-007** | `EP-04` | Advanced Search & Filter | Tìm kiếm và lọc đa tiêu chí trên `PROP-001` (tôn trọng `SALE`/`RENT`), Filter Chips, sắp xếp, phân trang, giữ ngữ cảnh khi quay lại. | P0 | `PBI-004` | `AC-007` | M | **MVP** |
| **PBI-008** | `EP-04` | Natural Language Search | Local Vietnamese rule-based parser (không AI/LLM) theo luồng 4 bước: nhập → chuyển bộ lọc → xác nhận → tìm kiếm + fallback FTS5. | P1 | `PBI-007` | `AC-008` | L | **MVP** |
| **PBI-009** | `EP-03` | Excel/CSV Import Wizard | Import BĐS hàng loạt (`COLL-002`), ánh xạ cột, chuẩn hóa VND/m², báo lỗi dòng, ghi `CrawlJob`/`SourceRecord`. | P0 | `PBI-003`, `PBI-004` | `AC-009` | L | **MVP** |
| **PBI-010** | `EP-03` | Duplicate Detection & Undo Merge | 3 mức `High` (auto-merge) / `Medium` (confirm) / `Low` (separate), bảo toàn mọi `SourceRecord`, hỗ trợ **Undo Merge**, không ghi đè dữ liệu đã xác minh. | P0 | `PBI-004`, `PBI-009` | `AC-010` | L | **MVP** |
| **PBI-011** | `EP-03` | Advanced Local-first Crawler | Đa website qua adapter riêng, URL thủ công & trang danh sách nơi được phép, queue, concurrency/resource limits, pause/resume/cancel, quét định kỳ cảnh báo (tuân thủ ToS). | P1 | `PBI-003`, `PBI-010` | `AC-011` | L | **MVP** |
| **PBI-012** | `EP-05` | Shortlist & Comparison | Yêu thích (`Favorite`), quản lý danh sách Shortlist (`SHRT-001/003`), so sánh song song 2+ BĐS (`SHRT-002`). | P1 | `PBI-004` | `AC-012` | M | **MVP** |
| **PBI-013** | `EP-06` | Customer CRUD, Pipeline & Appointments | Hồ sơ khách hàng, Pipeline 7 bước (thủ công), nguồn khách dropdown/tag, import Excel/CSV, `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản. | P0 | `PBI-002` | `AC-013` | L | **MVP** |
| **PBI-014** | `EP-06` | Customer Requirements | Lưu và cập nhật tiêu chí nhu cầu mua/thuê (`CustomerRequirement`) làm đầu vào cho Matching. | P0 | `PBI-013` | `AC-014` | S | **MVP** |
| **PBI-015** | `EP-07` | Condition-based Property Matching | Lọc theo điều kiện (**NO SCORING**) + Over-Budget Tolerance (`<= 10%` và `> 10%–20%` = Near Match; `> 20%` loại mặc định), hiển thị giá thực tế, chênh lệch & giải thích điều kiện khớp. | P0 | `PBI-004`, `PBI-014` | `AC-015` | M | **MVP** |
| **PBI-016** | `EP-08` | Property Recommendation | Giới thiệu BĐS cho khách (N–N, `REC-001`), cảnh báo giới thiệu trùng, lưu trạng thái xem nhà & phản hồi. | P0 | `PBI-004`, `PBI-013` | `AC-016` | M | **MVP** |
| **PBI-017** | `EP-06` | Interaction History & Reminder | Ghi nhận tương tác theo dòng thời gian (`INT-001`) và tạo nhắc việc theo thời hạn (`Reminder`). | P0 | `PBI-013` | `AC-017` | M | **MVP** |
| **PBI-018** | `EP-00` | Dashboard & Notification | Dashboard KPI + Action Center cơ bản (`DASH-001`) và Notification Center (`NOTI-001`). | P1 | `PBI-010`, `PBI-011`, `PBI-017` | `AC-018` | M | **MVP** |
| **PBI-019** | `EP-09` | Backup & Restore | Sao lưu tự động/thủ công, checksum kiểm tra toàn vẹn, tạo Pre-restore snapshot trước khi khôi phục (`SET-001`). | P0 | `PBI-001` | `AC-019` | M | **MVP** |
| **PBI-F01** | `EP-F1` | Marketing Operations | AI tạo nội dung, Template, AI Content QA, Media Library, Marketing Analytics. | P2 | MVP Complete | — | L | **Future** |
| **PBI-F02** | `EP-F2` | Transaction Management | Quản lý giao dịch mua/bán/thuê, chi phí/doanh thu/lợi nhuận & hoa hồng. | P2 | MVP Complete | — | L | **Future** |
| **PBI-F03** | `EP-F3` | Document Management | Kho tài liệu tập trung, xem trước, phiên bản & tham chiếu đa hồ sơ. | P2 | MVP Complete | — | L | **Future** |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng Epic Breakdown và Product Backlog chi tiết cho 19 hạng mục MVP và 3 nhóm Future Scope. |

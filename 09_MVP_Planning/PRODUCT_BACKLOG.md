# PRODUCT BACKLOG — Danh sách hạng mục triển khai (MVP & Future)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Độ phức tạp ước lượng tương đối `S / M / L`; không ước lượng thời gian lịch khi chưa chốt Tech Stack & nguồn lực)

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
| **PBI-004** | `EP-02` | Property CRUD & Custom Fields | Quản lý hồ sơ BĐS (`PROP-001/002/003`), cấu hình Custom Fields (`SET-002`), định dạng VND & m², Soft Delete. | P0 | `PBI-003` | `AC-004` | L | **MVP** |
| **PBI-005** | `EP-02` | Property Verification | Xác minh tổng thể và theo từng nhóm thông tin trên `PROP-002`, lưu `VerifiedAt`. | P0 | `PBI-004` | `AC-005` | M | **MVP** |
| **PBI-006** | `EP-02` | Property Change History | Tự động ghi lịch sử thay đổi quan trọng (giá, trạng thái, xác minh, gộp trùng) dạng append-only. | P0 | `PBI-004` | `AC-006` | S | **MVP** |
| **PBI-007** | `EP-04` | Advanced Search & Filter | Tìm kiếm và lọc đa tiêu chí trên `PROP-001`, Filter Chips, sắp xếp, phân trang, giữ ngữ cảnh khi quay lại. | P0 | `PBI-004` | `AC-007` | M | **MVP** |
| **PBI-008** | `EP-04` | Natural Language Search | Phân tích câu tìm kiếm tiếng Việt tự nhiên thành bộ lọc có cấu trúc + fallback full-text (`OQ-06`). | P1 | `PBI-007` | `AC-008` | L | **MVP** |
| **PBI-009** | `EP-03` | Excel/CSV Import Wizard | Import BĐS hàng loạt (`COLL-002`), ánh xạ cột, chuẩn hóa VND/m², báo lỗi dòng, ghi `CrawlJob`/`SourceRecord`. | P0 | `PBI-003`, `PBI-004` | `AC-009` | L | **MVP** |
| **PBI-010** | `EP-03` | Duplicate Detection & Merge | Tính `DuplicateScore`, tự động gộp độ tin cậy rất cao, hàng đợi duyệt trùng (`COLL-004/005`). | P0 | `PBI-004`, `PBI-009` | `AC-010` | L | **MVP** |
| **PBI-011** | `EP-03` | Website Crawler & Periodic Alert | Thu thập từ URL thủ công & bộ lọc khả thi (`COLL-003`); quét định kỳ ghi `SourceChangeLog` & tạo cảnh báo (không tự đổi trạng thái thực tế). | P1 | `PBI-003`, `PBI-010` | `AC-011` | L | **MVP** |
| **PBI-012** | `EP-05` | Shortlist & Comparison | Yêu thích (`Favorite`), quản lý danh sách Shortlist (`SHRT-001/003`), so sánh song song 2+ BĐS (`SHRT-002`). | P1 | `PBI-004` | `AC-012` | M | **MVP** |
| **PBI-013** | `EP-06` | Customer CRUD & Import | Quản lý hồ sơ khách hàng (`CRM-001/002/003`), cảnh báo trùng SĐT, import Excel/CSV (`CRM-004`), Pipeline. | P0 | `PBI-002` | `AC-013` | M | **MVP** |
| **PBI-014** | `EP-06` | Customer Requirements | Lưu và cập nhật tiêu chí nhu cầu mua/thuê (`CustomerRequirement`) làm đầu vào cho Matching. | P0 | `PBI-013` | `AC-014` | S | **MVP** |
| **PBI-015** | `EP-07` | Property Matching & Explanation | Chấm điểm theo Hard Filters + Soft Preferences + Weighting, xử lý Missing Data và hiển thị Match Explanation. | P0 | `PBI-004`, `PBI-014` | `AC-015` | L | **MVP** |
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

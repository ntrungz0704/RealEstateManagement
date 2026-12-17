# MODULE STRUCTURE — Cấu trúc Module & Mối quan hệ

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chờ Project Owner xác nhận; đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0 và [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md) v1.0)

---

## 1. Sơ đồ mối quan hệ giữa các Module (MVP)

```mermaid
flowchart LR
    SRC[Source Management] --> COLL[Data Collection & Duplicate Detection]
    COLL --> PROP[Property Management & Search]
    PROP --> SHRT[Shortlist & Comparison]
    PROP <--> MATCH[Property Matching & Recommendation]
    CRM[Customer CRM & Interaction History] <--> MATCH
    CRM --> SHRT
    PROP --> DASH[Dashboard & Notification]
    COLL --> DASH
    CRM --> DASH
    BKP[Backup & Auth] -.-> PROP
    BKP -.-> CRM
```

---

## 2. Chi tiết từng Module — MVP Scope `[Confirmed Scope / Proposed Structure]`

### 2.1. Dashboard (`DASH`)
- **Module Name:** Dashboard (Mức vận hành cơ bản)
- **Purpose:** Cung cấp góc nhìn tổng quan về kho BĐS, khách hàng và tập trung các đầu việc cần xử lý ngay (Action Center).
- **Main Pages:** `DASH-001` (Dashboard & Action Center cơ bản).
- **Core Actions:** Xem thống kê tổng quan; mở nhanh mục cần xử lý từ Action Center; truy cập nhanh các thao tác tạo mới.
- **Related Modules:** Property Management, Data Collection, Customer CRM, Notification.

### 2.2. Property Management & Property Search (`PROP`)
- **Module Name:** Property Management & Search
- **Purpose:** Quản lý tập trung toàn bộ hồ sơ BĐS (trường cố định, Notes, Custom Fields), trạng thái, xác minh dữ liệu, lịch sử thay đổi và tìm kiếm (nâng cao + ngôn ngữ tự nhiên).
- **Main Pages:** `PROP-001` (Danh sách & Tìm kiếm BĐS), `PROP-002` (Chi tiết BĐS), `PROP-003` (Tạo/Sửa BĐS), `SET-002` (Cấu hình Custom Fields).
- **Core Actions:** Tạo/sửa/lưu trữ BĐS; tìm kiếm bằng bộ lọc & ngôn ngữ tự nhiên; xác minh tổng thể và theo nhóm thông tin; xem lịch sử thay đổi; thêm vào Shortlist; giới thiệu cho khách hàng.
- **Related Modules:** Source Management, Data Collection, Property Matching, Property Recommendation, Shortlist, Dashboard.

### 2.3. Data Collection (`COLL`)
- **Module Name:** Data Collection & Duplicate Detection
- **Purpose:** Thu thập dữ liệu BĐS từ Excel/CSV và Website Crawler (URL thủ công, bộ lọc khả thi, quét định kỳ phát hiện thay đổi), đồng thời kiểm soát trùng lặp trước khi đưa vào kho chính.
- **Main Pages:** `COLL-001` (Trung tâm Thu thập & Lịch sử chạy), `COLL-002` (Import Excel/CSV), `COLL-003` (Website Crawler), `COLL-004` (Hàng đợi duyệt trùng), `COLL-005` (So sánh & Gộp trùng).
- **Core Actions:** Import file Excel/CSV kèm ánh xạ cột; crawl từ URL hoặc bộ lọc; xem lịch sử chạy & lỗi; duyệt gộp hoặc giữ riêng các bản ghi nghi ngờ trùng.
- **Related Modules:** Source Management, Property Management, Notification, Dashboard.

### 2.4. Source Management (`SRC`)
- **Module Name:** Source Management
- **Purpose:** Quản lý hồ sơ các nguồn cung cấp BĐS (Source Profile), theo dõi độ tin cậy và lịch sử thu thập dữ liệu của từng nguồn.
- **Main Pages:** `SRC-001` (Danh sách Source Profile), `SRC-002` (Chi tiết Source Profile), `SRC-003` (Tạo/Sửa Source Profile).
- **Core Actions:** Tạo/sửa Source Profile; đánh giá/cập nhật độ tin cậy; xem danh sách BĐS và lịch sử thu thập theo nguồn; đánh dấu nguồn ngưng hoạt động.
- **Related Modules:** Data Collection, Property Management.

### 2.5. Customer CRM, Matching, Recommendation & Interaction (`CRM`)
- **Module Name:** Customer CRM *(bao gồm Matching, Recommendation & Interaction History)*
- **Purpose:** Quản lý toàn diện khách hàng, nhu cầu, nguồn khách, tự động ghép nối BĐS phù hợp, theo dõi lịch sử giới thiệu/xem nhà/phản hồi và lịch sử tương tác.
- **Main Pages:** `CRM-001` (Danh sách Khách hàng), `CRM-002` (Chi tiết Khách hàng với 4 tab: Hồ sơ & Nhu cầu, Property Matching, Recommendations, Interaction History), `CRM-003` (Tạo/Sửa Khách hàng), `CRM-004` (Import Excel/CSV), `INT-001` (Ghi nhận tương tác), `REC-001` (Giới thiệu BĐS).
- **Core Actions:** Tạo/sửa/import khách hàng & nhu cầu; cập nhật trạng thái Pipeline; chạy/xem Property Matching; ghi nhận BĐS đã giới thiệu, lịch sử xem nhà & phản hồi; ghi nhận tương tác & nhắc việc.
- **Related Modules:** Property Management, Shortlist, Notification, Dashboard.

> **Lý do gộp trong cấu trúc điều hướng:** Property Matching, Property Recommendation và Interaction History là các chức năng gắn chặt trực tiếp vào ngữ cảnh của từng Khách hàng (và tham chiếu chéo từ Chi tiết BĐS), giúp tránh phân mảnh thành nhiều trang rời rạc và không trùng lặp chức năng.

### 2.6. Shortlist (`SHRT`)
- **Module Name:** Shortlist & Comparison
- **Purpose:** Gom nhóm các BĐS yêu thích/đang cân nhắc và so sánh song song để hỗ trợ ra quyết định hoặc tư vấn cho khách.
- **Main Pages:** `SHRT-001` (Danh sách Shortlist & Yêu thích), `SHRT-002` (So sánh BĐS), `SHRT-003` (Thêm vào Shortlist).
- **Core Actions:** Đánh dấu yêu thích; tạo/quản lý danh sách Shortlist; chọn từ 2 BĐS trở lên để so sánh cạnh nhau.
- **Related Modules:** Property Management, Customer CRM.

### 2.7. Notification (`NOTI`)
- **Module Name:** Notification Center (Mức cơ bản)
- **Purpose:** Tập trung cảnh báo hệ thống (biến động từ crawler, bản ghi trùng chờ duyệt) và nhắc việc theo thời hạn.
- **Main Pages:** `NOTI-001` (Notification Center — Drawer trên Topbar hoặc trang đầy đủ).
- **Core Actions:** Xem thông báo; lọc chưa đọc; đánh dấu đã đọc; điều hướng thẳng tới đối tượng liên quan.
- **Related Modules:** Data Collection, Property Management, Customer CRM, Dashboard.

### 2.8. Backup & Authentication (`SET` / `AUTH`)
- **Module Name:** System Settings, Backup & Single-user Auth
- **Purpose:** Bảo vệ quyền truy cập ứng dụng nội bộ và đảm bảo an toàn dữ liệu thông qua sao lưu tự động/thủ công và khôi phục dữ liệu.
- **Main Pages:** `AUTH-001` (Đăng nhập), `AUTH-002` (Thiết lập lần đầu), `SET-001` (Backup & Restore), `SET-003` (Tài khoản & Bảo mật).
- **Core Actions:** Đăng nhập/đăng xuất; đổi mật khẩu; cấu hình lịch backup tự động; thực hiện backup thủ công; khôi phục dữ liệu từ bản sao lưu.
- **Related Modules:** Toàn bộ hệ thống.

---

## 3. Module mở rộng — Future Scope (Tách biệt hoàn toàn khỏi MVP) `[Confirmed — Future]`

1. **Marketing Operations (`MKT`):** AI tạo nội dung, Template, AI Content QA, Media Library, quản lý trạng thái bài viết, ghi nhận tương tác thủ công & Marketing Analytics. *(Liên kết với: Property Management, Dashboard)*.
2. **Transaction Management (`TXN`):** Quản lý giao dịch mua/bán/thuê, chi phí/doanh thu/lợi nhuận và hoa hồng. *(Liên kết với: Property Management, Customer CRM, Document Management)*.
3. **Document Management (`DOC`):** Kho tài liệu tập trung, xem trước, phiên bản và tham chiếu đa hồ sơ. *(Liên kết với: Property Management, Customer CRM, Transaction Management)*.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Định nghĩa cấu trúc 8 nhóm module MVP, sơ đồ quan hệ và phân tách 3 module Future Scope. |

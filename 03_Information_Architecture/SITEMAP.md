# SITEMAP & PAGE INVENTORY — Kiến trúc thông tin hệ thống

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chờ Project Owner xác nhận; đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0)

---

## 1. Phân tích cấu trúc nghiệp vụ & Thao tác thường xuyên

### Nhóm nghiệp vụ trong MVP
1. **Điều hành & Theo dõi hằng ngày:** Dashboard (Action Center cơ bản), Notification Center.
2. **Quản lý Nguồn hàng (Supply Side):** Property Management (kho BĐS, tìm kiếm nâng cao & ngôn ngữ tự nhiên, xác minh, lịch sử thay đổi), Data Collection (Import Excel/CSV, Website Crawler, Duplicate Queue), Source Management (Source Profile, độ tin cậy, lịch sử thu thập).
3. **Quản lý Khách hàng & Kết nối (Demand & Matching Side):** Customer CRM (hồ sơ khách, nhu cầu, pipeline, Property Matching, Property Recommendation, Interaction History), Shortlist (danh sách yêu thích & so sánh BĐS).
4. **Hệ thống & An toàn dữ liệu:** Authentication (đăng nhập đơn lẻ), Backup & Restore, Cấu hình cơ bản (Custom Fields, tài khoản).

### Thao tác thường xuyên nhất (High-Frequency Actions)
- Tìm kiếm nhanh BĐS (bộ lọc / ngôn ngữ tự nhiên) và khách hàng.
- Thêm nhanh BĐS mới (thủ công hoặc dán URL crawler).
- Thêm nhanh khách hàng mới & nhu cầu.
- Ghi nhận tương tác (Interaction) hoặc giới thiệu BĐS (Recommendation) cho khách.
- Xử lý Action Center (duyệt BĐS nghi ngờ trùng lặp, kiểm tra cảnh báo crawler, xử lý nhắc việc đến hạn).

### Chức năng dùng chung (Shared Capabilities)
- **Global Search** (tìm nhanh BĐS, khách hàng, nguồn hàng).
- **Quick Actions** (tạo nhanh BĐS, khách hàng, tương tác từ mọi màn hình).
- **Notification Center** (drawer/popover truy cập từ thanh trên cùng).
- **Shortlist Picker** (thêm BĐS vào Shortlist trực tiếp từ danh sách hoặc chi tiết BĐS).

---

## 2. Sitemap — MVP Scope `[Proposed]`

```text
[AUTH] Xác thực (Ngoài App Shell)
└── AUTH-001: Đăng nhập (Login)
    └── AUTH-002: Thiết lập tài khoản lần đầu (First-time Setup)

[APP SHELL — MVP]
├── 1. Tổng quan (Dashboard)
│   └── DASH-001: Dashboard & Action Center cơ bản
│
├── 2. Kho BĐS (Properties)
│   ├── PROP-001: Danh sách & Tìm kiếm BĐS (Property List, Advanced Filter & Natural Language Search)
│   │   ├── [Modal/Drawer] PROP-003: Tạo / Chỉnh sửa nhanh BĐS (Create/Edit Property)
│   │   └── [Modal] SHRT-003: Thêm vào Shortlist
│   └── PROP-002: Chi tiết hồ sơ BĐS (Property Detail)
│       ├── Tab: Thông tin chung & Custom Fields
│       ├── Tab: Xác minh (Verification — Tổng thể & theo nhóm)
│       ├── Tab: Khách hàng liên quan (Recommendations & Phản hồi)
│       ├── Tab: Lịch sử thay đổi (Change History)
│       └── [Modal] REC-001: Giới thiệu BĐS cho khách hàng
│
├── 3. Thu thập dữ liệu (Data Collection)
│   ├── COLL-001: Trung tâm Thu thập & Lịch sử chạy (Collection Overview & Run History)
│   ├── COLL-002: Nhập từ Excel/CSV (Excel/CSV Import Wizard)
│   ├── COLL-003: Website Crawler (Nhập URL thủ công & Bộ lọc khả thi)
│   └── COLL-004: Hàng đợi duyệt trùng lặp (Duplicate Review Queue)
│       └── [Modal/Drawer] COLL-005: So sánh & Gộp hồ sơ trùng (Duplicate Merge Review)
│
├── 4. Nguồn hàng (Sources)
│   ├── SRC-001: Danh sách Source Profile (Source List)
│   │   └── [Modal/Drawer] SRC-003: Tạo / Chỉnh sửa Source Profile
│   └── SRC-002: Chi tiết Source Profile (Source Detail — Độ tin cậy, BĐS thuộc nguồn, Lịch sử thu thập)
│
├── 5. Khách hàng (Customers — CRM)
│   ├── CRM-001: Danh sách Khách hàng (Customer List & Pipeline Filter)
│   │   ├── [Modal/Drawer] CRM-003: Tạo / Chỉnh sửa Khách hàng & Nhu cầu
│   │   └── [Modal] CRM-004: Nhập Khách hàng từ Excel/CSV
│   └── CRM-002: Chi tiết Khách hàng (Customer Detail)
│       ├── Tab: Hồ sơ & Nhu cầu (Profile & Requirements)
│       ├── Tab: BĐS phù hợp (Property Matching)
│       ├── Tab: BĐS đã giới thiệu (Recommendations, Xem nhà & Phản hồi)
│       ├── Tab: Lịch sử tương tác (Interaction History)
│       ├── [Modal/Drawer] INT-001: Ghi nhận tương tác mới (Log Interaction)
│       └── [Modal] REC-001: Giới thiệu BĐS cho khách hàng
│
├── 6. Shortlist & So sánh (Shortlist)
│   ├── SHRT-001: Danh sách Shortlist & Yêu thích (Shortlist Overview)
│   └── SHRT-002: So sánh BĐS (Property Comparison View)
│
├── 7. Thông báo (Notifications — Truy cập qua Topbar Drawer hoặc trang đầy đủ)
│   └── NOTI-001: Notification Center & Nhắc việc theo thời hạn
│
└── 8. Cài đặt & Sao lưu (Settings)
    ├── SET-001: Sao lưu & Khôi phục dữ liệu (Backup & Restore)
    ├── SET-002: Cấu hình Trường tùy chỉnh (Custom Fields Management)
    └── SET-003: Tài khoản & Bảo mật (Account Password & Local Preferences)
```

---

## 3. Page Inventory — MVP Scope `[Proposed]`

> **Lưu ý:** Không có màn hình quản lý nhân viên hay phân quyền (Single-user). Mọi màn hình đều phục vụ trực tiếp một yêu cầu chức năng trong `PRD.md`.

| Mã màn hình | Tên màn hình | Loại | Module | Tham chiếu PRD |
|---|---|---|---|---|
| **AUTH-001** | Đăng nhập (Login) | Page | Authentication | `FR-AUTH-01` |
| **AUTH-002** | Thiết lập tài khoản lần đầu | Page | Authentication | `FR-AUTH-01` |
| **DASH-001** | Dashboard & Action Center cơ bản | Page | Dashboard | `FR-DASH-01` |
| **PROP-001** | Danh sách & Tìm kiếm BĐS (Nâng cao + Ngôn ngữ tự nhiên) | Page | Property Management / Search | `FR-PROP-01`, `FR-SRCH-01`, `FR-SRCH-02` |
| **PROP-002** | Chi tiết hồ sơ BĐS (Thông tin, Xác minh, Giới thiệu, Lịch sử) | Detail Page | Property Management | `FR-PROP-01`, `FR-PROP-02`, `FR-PROP-03`, `FR-REC-01` |
| **PROP-003** | Tạo / Chỉnh sửa BĐS | Modal / Drawer | Property Management | `FR-PROP-01` |
| **COLL-001** | Trung tâm Thu thập & Lịch sử chạy | Page | Data Collection | `FR-COLL-01`, `FR-COLL-02`, `FR-COLL-03` |
| **COLL-002** | Nhập BĐS từ Excel/CSV (Import Wizard) | Page / Modal | Data Collection | `FR-COLL-01` |
| **COLL-003** | Website Crawler (URL thủ công & Bộ lọc) | Page | Data Collection | `FR-COLL-02`, `FR-COLL-03` |
| **COLL-004** | Hàng đợi duyệt trùng lặp (Duplicate Queue) | Page | Data Collection | `FR-COLL-04` |
| **COLL-005** | So sánh & Gộp hồ sơ trùng | Modal / Drawer | Data Collection | `FR-COLL-04` |
| **SRC-001** | Danh sách Source Profile | Page | Source Management | `FR-SRC-01` |
| **SRC-002** | Chi tiết Source Profile | Detail Page | Source Management | `FR-SRC-01` |
| **SRC-003** | Tạo / Chỉnh sửa Source Profile | Modal / Drawer | Source Management | `FR-SRC-01` |
| **CRM-001** | Danh sách Khách hàng | Page | Customer CRM | `FR-CRM-01` |
| **CRM-002** | Chi tiết Khách hàng (Hồ sơ, Matching, Recommendation, Interaction) | Detail Page | Customer CRM | `FR-CRM-01`, `FR-MATCH-01`, `FR-REC-01`, `FR-INT-01` |
| **CRM-003** | Tạo / Chỉnh sửa Khách hàng & Nhu cầu | Modal / Drawer | Customer CRM | `FR-CRM-01` |
| **CRM-004** | Nhập Khách hàng từ Excel/CSV | Modal | Customer CRM | `FR-CRM-01` |
| **INT-001** | Ghi nhận tương tác mới | Modal / Drawer | Interaction History | `FR-INT-01` |
| **REC-001** | Giới thiệu BĐS cho khách hàng | Modal | Property Recommendation | `FR-REC-01` |
| **SHRT-001** | Danh sách Shortlist & Yêu thích | Page | Shortlist | `FR-SHRT-01` |
| **SHRT-002** | So sánh BĐS (Property Comparison) | Page | Shortlist | `FR-SHRT-01` |
| **SHRT-003** | Thêm BĐS vào Shortlist | Modal / Popover | Shortlist | `FR-SHRT-01` |
| **NOTI-001** | Notification Center & Nhắc việc | Drawer / Page | Notification | `FR-NOTI-01` |
| **SET-001** | Sao lưu & Khôi phục dữ liệu (Backup & Restore) | Page | Backup | `FR-BKP-01` |
| **SET-002** | Cấu hình Trường tùy chỉnh (Custom Fields) | Page | Property Management | `FR-PROP-01` |
| **SET-003** | Tài khoản & Bảo mật | Page | Authentication / Settings | `FR-AUTH-01` |

---

## 4. Future Scope Sitemap (Không xuất hiện trong MVP Navigation) `[Confirmed — Future]`

Các nhóm trang dưới đây chỉ được bổ sung ở các giai đoạn mở rộng:
- **Marketing Operations (`MKT-*`):** Danh sách bài viết (`Draft`/`Ready`/`Published`/`Archived`), Trình soạn thảo AI + Content QA, Quản lý Template, Media Library, Marketing Analytics.
- **Transaction Management (`TXN-*`):** Danh sách giao dịch, Chi tiết giao dịch (thương lượng → bàn giao), Theo dõi chi phí/doanh thu/lợi nhuận & Hoa hồng.
- **Document Management (`DOC-*`):** Kho tài liệu tập trung, Xem trước & Quản lý phiên bản tài liệu.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Thiết kế Sitemap và Page Inventory cho MVP, tách bạch Future Scope. |

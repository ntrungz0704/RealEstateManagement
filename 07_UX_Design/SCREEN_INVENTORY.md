# SCREEN INVENTORY — Danh mục màn hình MVP & Liên kết Wireframe

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Đồng bộ với [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md) v1.0 và [UX_SPECIFICATION.md](file:///e:/RealEstateManagement/07_UX_Design/UX_SPECIFICATION.md) v1.0)

---

| Screen ID | Tên màn hình | Kiểu hiển thị | Độ ưu tiên | Tài liệu Wireframe | Đặc tả chức năng |
|---|---|---|---|---|---|
| **AUTH-001** | Đăng nhập (Login) | Standalone Page | P0 | — *(Biểu mẫu chuẩn)* | `FR-AUTH-01` |
| **AUTH-002** | Thiết lập tài khoản lần đầu | Standalone Page | P0 | — *(Biểu mẫu chuẩn)* | `FR-AUTH-01` |
| **DASH-001** | Dashboard & Action Center cơ bản | Full Page | P0 | [WF_DASHBOARD.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_DASHBOARD.md) | `FR-DASH-01` |
| **PROP-001** | Danh sách & Tìm kiếm BĐS | Full Page | P0 | [WF_PROPERTY_LIST_AND_FORM.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_PROPERTY_LIST_AND_FORM.md) | `FEAT-PROP-01`, `FEAT-PROP-03` |
| **PROP-002** | Chi tiết hồ sơ BĐS | Detail Page (2-col) | P0 | [WF_PROPERTY_DETAIL.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_PROPERTY_DETAIL.md) | `FEAT-PROP-01`, `FEAT-PROP-02` |
| **PROP-003** | Tạo / Chỉnh sửa BĐS | Drawer | P0 | [WF_PROPERTY_LIST_AND_FORM.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_PROPERTY_LIST_AND_FORM.md) | `FEAT-PROP-01` |
| **COLL-001** | Trung tâm Thu thập & Lịch sử chạy | Full Page | P1 | [WF_IMPORT_AND_DUPLICATE.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_IMPORT_AND_DUPLICATE.md) | `FEAT-COLL-01`, `FEAT-COLL-02` |
| **COLL-002** | Nhập BĐS từ Excel/CSV | Stepper Page | P0 | [WF_IMPORT_AND_DUPLICATE.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_IMPORT_AND_DUPLICATE.md) | `FEAT-COLL-01` |
| **COLL-003** | Website Crawler (URL & Bộ lọc) | Full Page | P1 | — *(Theo luồng `UF-03`)* | `FEAT-COLL-02` |
| **COLL-004** | Hàng đợi duyệt trùng lặp | Full Page | P0 | [WF_IMPORT_AND_DUPLICATE.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_IMPORT_AND_DUPLICATE.md) | `FEAT-DUP-01` |
| **COLL-005** | So sánh & Gộp hồ sơ trùng | Drawer / Modal | P0 | [WF_IMPORT_AND_DUPLICATE.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_IMPORT_AND_DUPLICATE.md) | `FEAT-DUP-01` |
| **SRC-001** | Danh sách Source Profile | Full Page | P1 | — *(Data Table chuẩn)* | `FEAT-SRC-01` |
| **SRC-002** | Chi tiết Source Profile | Detail Page | P1 | — *(Detail 2-col chuẩn)* | `FEAT-SRC-01` |
| **SRC-003** | Tạo / Chỉnh sửa Source Profile | Drawer | P1 | — *(Form Drawer chuẩn)* | `FEAT-SRC-01` |
| **CRM-001** | Danh sách Khách hàng | Full Page | P0 | [WF_CUSTOMER_LIST_AND_DETAIL.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_CUSTOMER_LIST_AND_DETAIL.md) | `FEAT-CRM-01` |
| **CRM-002** | Chi tiết Khách hàng (4 Tabs) | Detail Page (2-col) | P0 | [WF_CUSTOMER_LIST_AND_DETAIL.md](file:///e:/RealEstateManagement/07_UX_Design/WIREFRAME/WF_CUSTOMER_LIST_AND_DETAIL.md) | `FEAT-CRM-01`, `FEAT-CRM-02`, `FEAT-MATCH-01`, `FEAT-REC-01`, `FEAT-INT-01` |
| **CRM-003** | Tạo / Chỉnh sửa Khách hàng | Drawer | P0 | — *(Form Drawer chuẩn)* | `FEAT-CRM-01` |
| **CRM-004** | Import Khách hàng từ Excel/CSV | Modal | P1 | — *(Tái sử dụng mẫu `COLL-002`)* | `FEAT-CRM-01` |
| **INT-001** | Ghi nhận tương tác mới | Drawer / Modal | P0 | — *(Form Drawer chuẩn)* | `FEAT-INT-01` |
| **REC-001** | Giới thiệu BĐS cho khách hàng | Modal | P0 | — *(Modal chọn đối tượng)* | `FEAT-REC-01` |
| **SHRT-001** | Danh sách Shortlist & Yêu thích | Full Page | P1 | — *(List + Grid chuẩn)* | `FEAT-SHRT-01` |
| **SHRT-002** | So sánh BĐS | Full Page (Matrix) | P1 | — *(Bảng so sánh cột)* | `FEAT-SHRT-01` |
| **SHRT-003** | Thêm BĐS vào Shortlist | Popover / Modal | P1 | — | `FEAT-SHRT-01` |
| **NOTI-001** | Notification Center & Nhắc việc | Drawer / Page | P0 | — *(List Drawer chuẩn)* | `FR-NOTI-01` |
| **SET-001** | Sao lưu & Khôi phục dữ liệu | Full Page | P0 | — *(Settings + Table)* | `FEAT-BKP-01` |
| **SET-002** | Cấu hình Custom Fields | Full Page | P1 | — *(Settings + Table)* | `FEAT-PROP-01` |
| **SET-003** | Tài khoản & Bảo mật | Full Page | P0 | — *(Settings Form)* | `FR-AUTH-01` |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Lập danh mục toàn bộ 27 màn hình MVP và liên kết tới các file wireframe low-fidelity. |

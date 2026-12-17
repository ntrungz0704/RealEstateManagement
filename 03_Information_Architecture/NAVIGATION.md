# NAVIGATION — Cấu trúc Sidebar & Quy tắc Điều hướng

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chờ Project Owner xác nhận; đồng bộ với [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md))

---

## 1. Sidebar Structure — MVP Scope `[Proposed]`

Thiết kế theo phong cách **Professional Workspace (Desktop-first)**, gom nhóm tối giản theo luồng công việc hằng ngày. **Không** hiển thị các mục thuộc Future Scope trong MVP Navigation.

### Cấu trúc nhóm & Thứ tự ưu tiên

| Thứ tự | Navigation Group | Navigation Item | Màn hình đích | Ghi chú ưu tiên |
|---|---|---|---|---|
| **1** | **Điều hành** *(Workspace)* | Tổng quan (Dashboard) | `DASH-001` | Điểm bắt đầu mỗi ngày, ưu tiên Action Center. |
| **2** | **Nguồn hàng** *(Supply)* | Kho BĐS (Properties) | `PROP-001` | Module sử dụng thường xuyên nhất (tìm kiếm, lọc, quản lý). |
| **3** | **Nguồn hàng** *(Supply)* | Shortlist & So sánh | `SHRT-001` | Truy cập nhanh các BĐS đang quan tâm để tư vấn. |
| **4** | **Nguồn hàng** *(Supply)* | Thu thập dữ liệu (Data Collection) | `COLL-001` | Import Excel/CSV, Crawler, Hàng đợi duyệt trùng (có badge số bản ghi chờ duyệt). |
| **5** | **Nguồn hàng** *(Supply)* | Nguồn hàng (Sources) | `SRC-001` | Quản lý Source Profile và độ tin cậy. |
| **6** | **Khách hàng** *(CRM)* | Khách hàng (Customers) | `CRM-001` | Hồ sơ khách, nhu cầu, Matching, Recommendation, Interaction History. |
| **7** | **Hệ thống** *(System — Gắn dưới cùng Sidebar)* | Cài đặt & Sao lưu (Settings) | `SET-001` | Backup & Restore, Custom Fields, Tài khoản & Bảo mật. |

### Các mục trên Top Header Bar (Dùng chung toàn ứng dụng)
- **Breadcrumb** (bên trái): Hiển thị vị trí hiện tại.
- **Global Search Trigger** (chính giữa / phím tắt `Ctrl+K` hoặc `Cmd+K`): Tìm nhanh toàn hệ thống.
- **Quick Actions (`+ Tạo mới`)** (bên phải): Tạo nhanh BĐS, Khách hàng, Tương tác.
- **Notification Center** (bên phải, có badge số lượng chưa đọc): Mở `NOTI-001`.

### Các mục CHỈ xuất hiện trong Future Scope (Ẩn hoàn toàn ở MVP) `[Confirmed — Future]`
- Nhóm **Marketing:** Bài viết & AI Content, Media Library, Templates, Marketing Analytics.
- Nhóm **Giao dịch (Transactions):** Quản lý giao dịch, Hoa hồng & Lợi nhuận.
- Nhóm **Tài liệu (Documents):** Kho tài liệu tập trung.

---

## 2. Navigation Rules `[Proposed]`

### 2.1. Breadcrumb
- **Hiển thị:** Luôn hiển thị ở cấp trang chi tiết (Level 2 trở đi) và các trang con trong Thu thập dữ liệu / Cài đặt.
- **Cấu trúc tối đa 3 cấp:** `[Tên Module] / [Tên đối tượng hoặc Trang con]` (ví dụ: `Kho BĐS / Nhà phố Quận 7 - 8.2 tỷ`, `Thu thập dữ liệu / Duyệt trùng lặp`).
- **Hành vi:** Nhấn vào cấp cha quay về danh sách tương ứng và giữ nguyên trạng thái bộ lọc gần nhất (nếu có).

### 2.2. Global Search
- **Phạm vi tìm kiếm (MVP):** Hồ sơ BĐS (tiêu đề, địa chỉ, mã BĐS), Hồ sơ Khách hàng (tên, số điện thoại), Source Profile (tên nguồn).
- **Cách kích hoạt:** Nhấn vào thanh tìm kiếm trên Topbar hoặc dùng phím tắt `Ctrl+K` / `Cmd+K`.
- **Kết quả:** Phân nhóm rõ theo loại đối tượng (`BĐS`, `Khách hàng`, `Nguồn hàng`), nhấn chọn để đi thẳng tới trang chi tiết (`PROP-002`, `CRM-002`, `SRC-002`).

### 2.3. Quick Actions
- **Mục đích:** Giảm số bước cho các thao tác phát sinh liên tục trong ngày.
- **Danh sách hành động trong menu `+ Tạo mới` (MVP):**
  1. Thêm BĐS mới (`PROP-003`)
  2. Thêm Khách hàng mới (`CRM-003`)
  3. Ghi nhận tương tác (`INT-001`)
  4. Nhập BĐS từ Excel/CSV (`COLL-002`)
  5. Thu thập từ URL (`COLL-003`)

### 2.4. Contextual Navigation (Điều hướng theo ngữ cảnh)
- **Từ Chi tiết BĐS (`PROP-002`):**
  - Nhấn tên Source Profile → Mở `SRC-002`.
  - Nhấn tên khách hàng trong tab *Khách hàng liên quan* → Mở `CRM-002`.
  - Nhấn *Giới thiệu cho khách* → Mở `REC-001` đã điền sẵn BĐS hiện tại.
- **Từ Chi tiết Khách hàng (`CRM-002`):**
  - Nhấn vào một BĐS trong tab *Property Matching* hoặc *BĐS đã giới thiệu* → Mở `PROP-002`.
  - Nhấn *So sánh các BĐS đã chọn* → Mở `SHRT-002`.
- **Từ Dashboard Action Center (`DASH-001`) & Notification Center (`NOTI-001`):**
  - Nhấn cảnh báo crawler → Mở `PROP-002` tương ứng.
  - Nhấn cảnh báo trùng lặp → Mở `COLL-004` / `COLL-005`.
  - Nhấn nhắc việc khách hàng → Mở `CRM-002` (tab Lịch sử tương tác).

### 2.5. Back Navigation
- Mọi trang chi tiết (`PROP-002`, `CRM-002`, `SRC-002`, `SHRT-002`) phải có nút **Quay lại** rõ ràng ở đầu trang (ngoài nút Back của trình duyệt).
- **Bảo toàn ngữ cảnh:** Khi quay lại từ trang chi tiết về trang danh sách (`PROP-001`, `CRM-001`), hệ thống giữ nguyên từ khóa tìm kiếm, bộ lọc và vị trí trang (pagination) trước đó.
- **Cảnh báo mất dữ liệu:** Khi người dùng đang sửa biểu mẫu trong Modal/Drawer hoặc trang nhập liệu mà nhấn Quay lại/Đóng khi có thay đổi chưa lưu, hệ thống hiển thị hộp thoại xác nhận trước khi thoát.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Thiết kế cấu trúc Sidebar MVP và 5 nhóm quy tắc điều hướng. |

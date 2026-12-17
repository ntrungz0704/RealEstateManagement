# UX SPECIFICATION — Đặc tả trải nghiệm người dùng (MVP)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chưa thiết kế màu sắc / High-fidelity UI; đồng bộ với [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md) v1.0 và các tài liệu `06_Functional_Specification/`)

---

## 1. Design Direction & UX Principles `[Confirmed]`

- **Phong cách:** **Professional Workspace** — **Hybrid Minimal + Data-rich** (tối giản về khung điều hướng và khoảng thở, nhưng giàu thông tin và mật độ dữ liệu cao ở bảng/hồ sơ chi tiết).
- **Tư duy tham khảo (không sao chép nguyên giao diện):**
  - *Attio:* Hồ sơ thực thể dạng 2 cột (thuộc tính bên trái, hoạt động/tab ngữ cảnh bên phải), bộ lọc linh hoạt.
  - *Linear:* Tốc độ phản hồi tức thì, phím tắt bàn phím (`Ctrl+K`), giao diện gọn sạch không chi tiết thừa.
  - *Notion:* Khả năng mở rộng trường tùy chỉnh (Custom Fields) và ghi chú tự nhiên.
  - *HubSpot:* Dòng thời gian tương tác khách hàng (Interaction Timeline) và Pipeline rõ ràng.
- **Thiết bị:** **Desktop-first** (tối ưu cho màn hình 1280px–1920px+), **Responsive** (tự động thu gọn sidebar và xếp cột hợp lý trên tablet/mobile).
- **9 Nguyên tắc UX cốt lõi:** Task-oriented • Clear Information Hierarchy • Low Cognitive Load • Consistent Interaction • Efficient Data Entry • Fast Search & Filtering • Contextual Actions • Clear Feedback • Error Prevention.

---

## 2. UX Interaction Patterns (12 Thành phần cốt lõi) `[Proposed]`

| Thành phần | Quy chuẩn hành vi UX |
|---|---|
| **1. Data Tables** | Cố định tiêu đề cột (sticky header), sắp xếp theo cột, định dạng số canh phải (giá VND, diện tích m²), có hàng hành động nhanh khi hover, hỗ trợ phân trang rõ ràng. |
| **2. Advanced Filters** | Thanh bộ lọc nằm ngay trên bảng dữ liệu; các bộ lọc đang bật hiển thị dạng **Filter Chips** có nút `×` xóa nhanh từng điều kiện và nút *Đặt lại tất cả*. |
| **3. Search** | Hỗ trợ 2 tầng: **Global Search** (`Ctrl+K` / `Cmd+K`) tìm nhanh thực thể toàn hệ thống; **Property Search** hỗ trợ nhập tiếng Việt tự nhiên và tự động hiển thị chip tiêu chí đã nhận diện để người dùng kiểm chứng. |
| **4. Detail Views** | Bố cục **2 cột (Master–Context)**: Cột trái (30–35%) cố định tóm tắt thông tin chính, trạng thái, xác minh & thao tác nhanh; Cột phải (65–70%) chứa các Tab nội dung sâu. |
| **5. Forms** | Nhóm trường logic (Thông tin cơ bản → Vị trí → Giá & Diện tích → Custom Fields → Ghi chú); validate ngay khi rời ô (on-blur) và khi lưu; cảnh báo nếu thoát khi có thay đổi chưa lưu. |
| **6. Modal** | Dùng cho tác vụ tập trung, ngắn gọn, có điểm kết thúc rõ ràng: Giới thiệu BĐS (`REC-001`), Thêm vào Shortlist (`SHRT-003`), Xác nhận nguy hiểm (Restore, Soft Delete). |
| **7. Drawer (Slide-over)** | Dùng cho biểu mẫu nhập/sửa nhanh (`PROP-003`, `CRM-003`, `INT-001`, `COLL-005`) hoặc Notification Center (`NOTI-001`) để không làm mất ngữ cảnh danh sách phía sau. |
| **8. Tabs** | Dùng trong trang chi tiết (`PROP-002`, `CRM-002`) để phân tách nội dung lớn mà không phải tải lại toàn trang; hiển thị số đếm (count badge) trên tên tab (ví dụ: *BĐS phù hợp (6)*). |
| **9. Bulk Actions** | Khi tích chọn `>= 1` dòng trên bảng dữ liệu, hiện thanh hành động nổi phía trên/dưới bảng (ví dụ: *Thêm vào Shortlist*, *So sánh*, *Đổi trạng thái*). |
| **10. Toast Notifications** | Hiển thị góc dưới-phải, tự ẩn sau 4–5 giây cho thông báo thành công/thông tin; giữ lâu hơn hoặc có nút đóng cho lỗi. Không che nút hành động chính. |
| **11. Confirmation Dialogs** | Bắt buộc cho hành động có tác động lớn: Soft Delete, Gộp trùng thủ công, Khôi phục dữ liệu (Restore — xác nhận 2 bước). Nút hành động chính nêu rõ động từ cụ thể (ví dụ: *Xác nhận khôi phục*). |
| **12. Keyboard Shortcuts** | `Ctrl+K` / `Cmd+K`: Mở Global Search; `Esc`: Đóng Modal/Drawer; `N` (tại danh sách): Tạo mới bản ghi; `Enter`: Xác nhận tìm kiếm/lưu form. |

---

## 3. Screen Specifications (Đặc tả chi tiết các màn hình MVP)

### 3.1. `DASH-001` — Dashboard & Action Center cơ bản
- **Purpose:** Điểm bắt đầu hằng ngày, giúp nắm bắt nhanh tình trạng kho hàng, khách hàng và xử lý ngay các việc tồn đọng.
- **User Goal:** Biết ngay hôm nay có bao nhiêu cảnh báo crawler, bao nhiêu BĐS nghi ngờ trùng lặp và khách hàng nào đến hạn chăm sóc.
- **Layout Structure:** Hàng trên: 4 thẻ chỉ số tóm tắt (KPI Summary Cards); Phần chính bên trái (65%): **Action Center** chia 3 nhóm (Nhắc việc đến hạn, Trùng lặp chờ duyệt, Cảnh báo crawler); Bên phải (35%): Hoạt động gần đây & Lối tắt nhanh.
- **Main Components:** KPI Cards, Action List Items (có nút xử lý trực tiếp), Quick Action Buttons.
- **Data Displayed:** Tổng BĐS khả dụng, Tỷ lệ BĐS đã xác minh, Khách hàng đang chăm sóc, Danh sách việc cần xử lý.
- **User Actions:** Nhấn vào mục Action Center để đi thẳng tới `PROP-002`, `COLL-004`, `CRM-002`; Đánh dấu hoàn thành nhắc việc.
- **Interaction Behavior:** Đánh dấu xong nhắc việc → cập nhật ngay danh sách và giảm bộ đếm.
- **States:**
  - *Empty:* Lần đầu sử dụng → Hiển thị hướng dẫn khởi tạo 3 bước (Thêm nguồn → Nhập BĐS → Thêm khách hàng).
  - *Loading:* Skeleton cho 4 KPI cards và danh sách Action Center.
  - *Error:* Thông báo lỗi tải bảng điều khiển kèm nút *Thử lại*.
  - *Success:* Hiển thị đầy đủ dữ liệu thực tế.
- **Responsive Behavior:** Tablet/Mobile xếp KPI cards thành 2×2 hoặc 1 cột; Action Center xếp trên khối Hoạt động gần đây.

---

### 3.2. `PROP-001` — Danh sách & Tìm kiếm BĐS
- **Purpose:** Trung tâm tra cứu, lọc và quản lý toàn bộ kho BĐS.
- **User Goal:** Tìm nhanh BĐS bằng tiếng Việt tự nhiên hoặc bộ lọc đa tiêu chí, chọn BĐS để xem chi tiết, thêm Shortlist hoặc so sánh.
- **Layout Structure:** Thanh công cụ trên cùng (Ô tìm kiếm ngôn ngữ tự nhiên + nút `+ Thêm BĐS` + nút `Import`); Hàng bộ lọc nhanh & Filter Chips; Bảng dữ liệu BĐS chính (Data Table) có phân trang.
- **Main Components:** Natural Language Search Input, Multi-criteria Filter Bar, Filter Chips, Data Table, Bulk Action Bar.
- **Data Displayed:** Mã BĐS, Tiêu đề & Địa chỉ, Loại hình, Giá (VND) & Đơn giá/m², Diện tích (m²), Trạng thái, Xác minh (badge), Nguồn, Ngày cập nhật.
- **User Actions:** Tìm kiếm, Lọc, Sắp xếp, Chọn nhiều để So sánh / Thêm Shortlist, Mở `PROP-002`, Tạo mới `PROP-003`.
- **Interaction Behavior:** Nhấn vào dòng mở `PROP-002`; quay lại từ `PROP-002` giữ nguyên bộ lọc & trang hiện tại.
- **States:**
  - *Empty:* Chưa có BĐS (nút *Thêm BĐS đầu tiên* / *Import Excel*) hoặc Không có kết quả khớp bộ lọc (nút *Xóa bộ lọc*).
  - *Loading:* Skeleton rows trên bảng.
  - *Error:* Cảnh báo lỗi truy vấn kèm nút *Tải lại*.
  - *Success:* Danh sách BĐS + tổng số kết quả.
- **Responsive Behavior:** Trên màn hình nhỏ, ẩn bớt cột phụ (Nguồn, Ngày cập nhật) hoặc chuyển sang dạng Card List.

---

### 3.3. `PROP-002` — Chi tiết hồ sơ BĐS
- **Purpose:** Hiển thị toàn diện thông tin, trạng thái xác minh, lịch sử giới thiệu và lịch sử thay đổi của 1 BĐS.
- **User Goal:** Kiểm tra thông tin, xác minh dữ liệu, giới thiệu BĐS cho khách hoặc cập nhật giá/trạng thái.
- **Layout Structure:** Header (Breadcrumb, Mã BĐS, Tiêu đề, Trạng thái, nút *Chỉnh sửa*, *Giới thiệu cho khách*, *Thêm Shortlist*); Nội dung 2 cột: Cột trái (Tóm tắt Giá/Diện tích/Vị trí/Nguồn/Xác minh tổng thể), Cột phải (4 Tabs: *Thông tin & Custom Fields*, *Xác minh*, *Khách hàng liên quan*, *Lịch sử thay đổi*).
- **Main Components:** Entity Header, Summary Sidebar, Tabbed Workspace, Verification Checklist, Change History Timeline.
- **Data Displayed:** Toàn bộ trường cố định, `PropertyLocation`, `PropertyFeature`, `PropertyVerification`, `PropertyRecommendation`, `PropertyHistory`, danh sách `SourceRecord` liên kết.
- **User Actions:** Chỉnh sửa (`PROP-003`), Xác minh từng nhóm & tổng thể, Giới thiệu cho khách (`REC-001`), Thêm Shortlist (`SHRT-003`), Xóa mềm.
- **Interaction Behavior:** Chuyển tab không tải lại trang; cập nhật xác minh lưu ngay và cập nhật badge trên header.
- **States:** *Empty* (tab Khách hàng liên quan hoặc Lịch sử chưa có dữ liệu), *Loading* (skeleton 2 cột), *Error* (không tìm thấy BĐS / lỗi lưu), *Success* (toast xác nhận).
- **Responsive Behavior:** Cột trái xếp lên trên, khối Tabs xếp bên dưới.

---

### 3.4. `PROP-003` — Tạo / Chỉnh sửa BĐS (Drawer)
- **Purpose:** Nhập liệu nhanh và chính xác hồ sơ BĐS.
- **User Goal:** Tạo hoặc sửa BĐS mà không bị rối mắt, tự động phát hiện lỗi nhập và trùng lặp.
- **Layout Structure:** Drawer mở từ bên phải (rộng 600–720px trên desktop), chia từng mục rõ ràng (Thông tin cơ bản, Vị trí, Giá & Diện tích, Nguồn hàng, Custom Fields, Ghi chú), thanh footer cố định chứa nút *Hủy* và *Lưu*.
- **States:** Validate trực tiếp từng trường; nếu nghi ngờ trùng hiển thị hộp cảnh báo ngay trên đầu Drawer trước khi xác nhận lưu.

---

### 3.5. `COLL-002` (Import Excel/CSV) & `COLL-004/005` (Duyệt trùng lặp)
- **Import (`COLL-002`):** Dạng **Stepper 4 bước**: (1) Tải file & Chọn nguồn → (2) Ánh xạ cột → (3) Xem trước & Kiểm tra lỗi → (4) Kết quả Import.
- **Duplicate Queue (`COLL-004` & `COLL-005`):** Danh sách cặp nghi ngờ trùng kèm điểm `DuplicateScore`; mở `COLL-005` hiển thị **bảng so sánh 2 cột** (Hồ sơ hiện có vs. Bản ghi mới thu thập), tô nổi các trường khác biệt để chọn giữ giá trị nào khi *Gộp hồ sơ* hoặc chọn *Giữ riêng biệt*.

---

### 3.6. `CRM-001` (Danh sách Khách hàng) & `CRM-002` (Chi tiết Khách hàng)
- **Danh sách (`CRM-001`):** Thanh lọc theo `PipelineStage`, `LeadSource`, ô tìm kiếm tên/SĐT, nút `+ Thêm khách hàng` (`CRM-003`), nút `Import Excel/CSV` (`CRM-004`), bảng dữ liệu hiển thị Tên, SĐT, Giai đoạn Pipeline, Tóm tắt nhu cầu, Nguồn khách, Tương tác gần nhất.
- **Chi tiết (`CRM-002`):** Bố cục **2 cột**:
  - *Cột trái:* Thông tin liên hệ, Nguồn khách, Selector chuyển nhanh `PipelineStage`, Tóm tắt nhu cầu đang hoạt động (`CustomerRequirement`), Nút hành động nhanh (*Ghi nhận tương tác*, *Giới thiệu BĐS*).
  - *Cột phải (4 Tabs):*
    1. **Hồ sơ & Nhu cầu:** Xem/sửa chi tiết các tiêu chí nhu cầu.
    2. **BĐS phù hợp (Property Matching):** Danh sách BĐS xếp theo điểm, mỗi thẻ BĐS **bắt buộc hiển thị khối Match Explanation** (các dòng `✅ Khớp` / `⚠️ Lệch` / `ℹ️ Thiếu dữ liệu`) kèm nút *Thêm Shortlist*, *So sánh*, *Giới thiệu ngay*.
    3. **BĐS đã giới thiệu (Recommendation History):** Danh sách BĐS đã gửi kèm ngày giới thiệu, trạng thái (`Đã gửi`, `Quan tâm`, `Đã xem nhà`, `Từ chối`) và ô cập nhật phản hồi nhanh.
    4. **Lịch sử tương tác (Interaction History):** Dòng thời gian theo thứ tự mới nhất, hiển thị kênh liên hệ, tóm tắt trao đổi và nhắc việc đính kèm.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng UX Specification gồm Design Direction, 12 UX Patterns và đặc tả chi tiết các màn hình MVP. |

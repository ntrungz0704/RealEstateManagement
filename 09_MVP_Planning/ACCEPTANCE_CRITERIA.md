# ACCEPTANCE CRITERIA & TEST STRATEGY — Tiêu chí nghiệm thu & Chiến lược kiểm thử

> **Phiên bản:** v2.1  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Finalized Draft — Chờ Project Owner ký duyệt cuối (Đồng bộ với [PRODUCT_BACKLOG.md](./PRODUCT_BACKLOG.md) v2.0)

---

## 1. Acceptance Criteria (Given / When / Then — Nhóm tiêu chí nghiệm thu cốt lõi)

- **`AC-001` (Auth):** **Given** người dùng chưa đăng nhập, **When** truy cập bất kỳ màn hình nội bộ nào, **Then** hệ thống chuyển hướng về `AUTH-001`; chỉ cho phép truy cập sau khi nhập đúng mật khẩu đã được băm an toàn (session timeout 24 giờ, khóa tạm 15 phút sau 5 lần đăng nhập sai theo Q1).
- **`AC-002` (App Shell & Navigation):** **Given** người dùng đã đăng nhập, **When** truy cập ứng dụng trên desktop, **Then** Sidebar hiển thị đúng 7 mục MVP (không hiển thị Marketing/Transaction/Documents), Topbar hiển thị Breadcrumb, Quick Actions và phím tắt `Ctrl+K` / `Cmd+K` mở Global Search.
- **`AC-003` (Source Profile CRUD):** **Given** người dùng ở `SRC-001`, **When** tạo mới hoặc chỉnh sửa một `PropertySource` với `TrustScore` từ `1–5` rồi lưu, **Then** hồ sơ nguồn hiển thị trên `SRC-001`/`SRC-002` và xóa mềm (Soft Delete) không làm mất liên kết lịch sử với các `SourceRecord` đã thu thập.
- **`AC-004` (Property CRUD):** **Given** người dùng mở `PROP-003`, **When** nhập đầy đủ trường bắt buộc, giá `7800000000` và Custom Field rồi lưu, **Then** hồ sơ được lưu, hiển thị giá chuẩn VN (`7.800.000.000 ₫`) và có mặt trên `PROP-001`.
- **`AC-005` & `AC-006` (Verification & History):** **Given** BĐS đã tồn tại, **When** người dùng cập nhật xác minh nhóm *Pháp lý* hoặc đổi giá bán, **Then** `PropertyHistory` tự động ghi nhận giá trị cũ → mới kèm thời điểm và không thể bị xóa.
- **`AC-007` & `AC-008` (Search & NL Search):** **Given** kho có nhiều BĐS, **When** người dùng nhập *"nhà phố quận 7 dưới 8 tỷ"*, **Then** hệ thống hiển thị các Filter Chips đã nhận diện và trả về đúng tập BĐS phù hợp; khi quay lại từ `PROP-002` vẫn giữ nguyên bộ lọc.
- **`AC-009` (Excel/CSV Import):** **Given** file CSV có cả dòng hợp lệ và dòng lỗi định dạng, **When** chạy Import trên `COLL-002`, **Then** các dòng hợp lệ được lưu `SourceRecord`, dòng lỗi được báo rõ số dòng/lý do mà không làm hỏng đợt import.
- **`AC-010` (Duplicate Detection — 3 mức `High / Medium / Low` & Undo Merge):**
  - **Given** bản ghi thu thập mới được phân loại mức **High confidence**, **When** hoàn tất thu thập, **Then** hệ thống tự động gộp vào `Property` hiện có, bảo toàn toàn bộ `SourceRecord`, ghi lịch sử gộp vào `PropertyHistory`, hỗ trợ **Undo Merge**, và **không bao giờ ghi đè dữ liệu đã xác minh bằng dữ liệu crawler chưa xác minh**.
  - **Given** bản ghi thu thập mới được phân loại mức **Medium confidence**, **When** hoàn tất thu thập, **Then** hệ thống không tự gộp mà cảnh báo và đẩy vào `COLL-004` chờ người dùng đối chiếu & xác nhận trên `COLL-005` (khi xác nhận gộp vẫn bảo toàn `SourceRecord`, ghi lịch sử gộp và hỗ trợ Undo Merge).
  - **Given** bản ghi thu thập mới được phân loại mức **Low confidence**, **When** hoàn tất thu thập, **Then** hệ thống giữ riêng biệt và tạo hồ sơ `Property` mới độc lập.
  - *(Lưu ý: Không tự bịa ngưỡng số hay công thức; `TQ-01` giữ trạng thái mở cho tới khi kiểm thử trên dữ liệu mẫu).*
- **`AC-011` (Crawler Alert):** **Given** crawler định kỳ phát hiện giá trên web gốc thay đổi, **When** hoàn tất quét, **Then** hệ thống ghi `SourceChangeLog` và tạo thông báo tại `NOTI-001`, tuyệt đối không tự động thay đổi `Property.Status` hay ghi đè giá đã xác minh.
- **`AC-015` (Condition-based Property Matching — NO SCORING):** **Given** Khách hàng có nhu cầu mua (`SALE`) ngân sách tối đa 8 tỷ đang `IsActive = true`, **When** mở tab *BĐS phù hợp* trên `CRM-002`, **Then** hệ thống lọc theo điều kiện (không tính điểm % hay trọng số), hiển thị BĐS trong ngân sách ở nhóm **Normal Match**, BĐS vượt tối đa `<= 10%` và `> 10%–20%` ở nhóm **Near Match** kèm giá thực tế & chênh lệch, và loại BĐS vượt `> 20%` khỏi Near Match mặc định.
- **`AC-016` (Recommendation N–N):** **Given** BĐS A đã giới thiệu cho Khách X, **When** giới thiệu tiếp BĐS A cho Khách Y, **Then** cả 2 khách đều hiển thị trên `PROP-002` với trạng thái phản hồi độc lập; nếu giới thiệu lại cho Khách X, hệ thống cảnh báo trùng.
- **`AC-019` (Full Recoverable Backup & Restore):**
  - **Given** hệ thống thực hiện Backup tự động hàng ngày hoặc Backup thủ công, **When** quá trình hoàn tất, **Then** gói sao lưu tại thư mục cục bộ bao gồm đầy đủ: **SQLite database snapshot**, **toàn bộ ảnh BĐS (`media/`)**, **tài liệu PDF/cơ bản (`documents/`)**, và **backup manifest** chứa SHA-256 checksum từng file; các bản quá hạn theo Retention Policy được tự động dọn dẹp.
  - **Given** người dùng chọn Restore một gói sao lưu trên `SET-001`, **When** xác nhận khôi phục, **Then** hệ thống kiểm tra toàn vẹn manifest và checksum của DB + media/documents trước; nếu hợp lệ thì tạo `PRE_RESTORE` snapshot cho toàn bộ trạng thái hiện tại, rồi khôi phục theo thứ tự (tạm dừng tiến trình ghi → khôi phục SQLite → khôi phục media/documents → xác minh khớp tham chiếu). Nếu DB bị hỏng/thiếu thì hủy toàn bộ Restore và giữ nguyên dữ liệu hiện tại; nếu thiếu/hỏng file media/document thì báo lỗi rõ ràng và không báo thành công giả.

---

## 2. Test Strategy (Chiến lược kiểm thử 7 lớp) `[Proposed]`

| Lớp kiểm thử | Phạm vi & Mục tiêu | Trọng tâm kiểm tra |
|---|---|---|
| **1. Unit Tests** | Các hàm nghiệp vụ lõi độc lập. | Chuẩn hóa VND/m², bộ phân tích Local Vietnamese Rule-based NL Search, quy tắc lọc điều kiện & biên độ 10–20% `Property Matching` (không scoring), validate input. |
| **2. Integration Tests** | Tương tác giữa các module và tầng lưu trữ dữ liệu. | Luồng `SourceRecord` → `Property` + `PropertyHistory`; quan hệ N–N `Customer` ↔ `Property`; đồng bộ `Reminder` → `Notification`. |
| **3. End-to-End (E2E) Tests** | Các luồng người dùng hoàn chỉnh trên trình duyệt desktop. | Đăng nhập → Tạo nguồn → Nhập BĐS → Xác minh → Tạo khách & nhu cầu → Chạy Matching → Giới thiệu BĐS → Ghi nhận tương tác. |
| **4. Data Validation Tests** | Kiểm soát dữ liệu biên và dữ liệu bẩn. | Giá âm/ký tự lạ, `Min > Max`, URL sai định dạng, thiếu trường bắt buộc, ký tự tiếng Việt có dấu trong tìm kiếm. |
| **5. Import Tests** | Bộ file mẫu Excel/CSV thực tế. | File UTF-8 tiếng Việt, file thiếu cột, file có dòng trống, file chứa bản ghi trùng 100% và bản ghi nghi ngờ trùng. |
| **6. Backup / Restore Tests** | An toàn dữ liệu Local-first. | Sao lưu thủ công/tự động, kiểm thử khôi phục trên môi trường sạch, kiểm thử file backup bị sửa đổi/hỏng (checksum fail), xác minh `PRE_RESTORE` snapshot. |
| **7. UX Validation** | Trải nghiệm thực tế với Project Owner. | Kiểm tra độ rõ ràng của bảng dữ liệu, tốc độ lọc/tìm kiếm, phím tắt `Ctrl+K`, trạng thái Empty/Loading/Error và tính dễ hiểu của Match Explanation. |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng Acceptance Criteria (Given/When/Then) và Chiến lược kiểm thử 7 lớp cho MVP. |

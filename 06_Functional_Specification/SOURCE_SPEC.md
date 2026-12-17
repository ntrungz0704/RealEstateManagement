# DATA COLLECTION, SOURCE MANAGEMENT & DUPLICATE DETECTION SPECIFICATION

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ với `OQ-07` và `OQ-08`)

---

## 1. `FEAT-COLL-01` — Nhập dữ liệu BĐS từ Excel/CSV

### Identification
- **Feature ID:** `FEAT-COLL-01`
- **Feature Name:** Import BĐS hàng loạt từ Excel/CSV
- **Module:** Data Collection (`COLL-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Chuyển đổi nhanh nguồn hàng đang lưu trên bảng tính vào hệ thống có cấu trúc.
- **User Goal:** Tải file Excel/CSV, ánh xạ cột và nhập hàng loạt BĐS có kiểm soát lỗi và trùng lặp.
- **Expected Outcome:** Bản ghi hợp lệ được chuẩn hóa, lưu vào `SourceRecord` + `Property` (hoặc hàng đợi trùng), bản ghi lỗi được báo rõ.

### Inputs
- **Required Fields:** File `.xlsx`/`.csv`, `SourceId` (UUID), bảng ánh xạ cột (`ColumnMapping`).
- **Validation Rules:** File đọc được, có ít nhất 1 dòng dữ liệu; cột bắt buộc (`Title`) phải được ánh xạ.

### Processing
- **Business Logic:** Tạo `CrawlJob (JobType = EXCEL_IMPORT)` → Đọc từng dòng → Lưu nguyên bản vào `SourceRecord.RawPayload` → Chuẩn hóa sang `NormalizedPayload` (VND, m², địa chỉ) → Chạy `FEAT-DUP-01` → Ghi `CrawlResult` cho từng dòng.
- **Data Transformation:** Quy đổi đơn vị giá/diện tích nếu nhận diện được; đánh dấu lỗi cho dòng không thể chuyển đổi (`EC-01`, `EC-02`).

### Outputs
- **Results:** Báo cáo tổng kết (`TotalItems`, `SuccessCount`, `AutoMergedCount`, `PendingDuplicateCount`, `ErrorCount`) và danh sách dòng lỗi.
- **Status:** `CrawlJob.Status` (`SUCCESS`, `PARTIAL`, `FAILED`).
- **Notifications:** Thông báo hoàn tất import; nếu có bản ghi nghi ngờ trùng thì tạo thông báo tại `NOTI-001`.
- **Error Messages:** Báo chi tiết số dòng và tên cột bị lỗi định dạng hoặc thiếu dữ liệu.

### User Interactions
- **Available Actions:** Chọn file, Ánh xạ cột, Xem trước dữ liệu chuẩn hóa, Chạy Import, Xem/Tải danh sách dòng lỗi, Hủy bỏ.

### Business Rules
- Tuân thủ `BR-COLL-01`, `BR-COLL-03`, `BR-COLL-04`. Không dừng toàn bộ file chỉ vì một vài dòng lỗi.

### Acceptance Criteria
- **Given** file CSV có 10 dòng (8 hợp lệ, 1 trùng nghi ngờ, 1 thiếu tiêu đề), **When** người dùng chạy Import, **Then** 8 dòng tạo BĐS mới, 1 dòng vào `COLL-004`, 1 dòng báo lỗi và `CrawlJob` ghi trạng thái `PARTIAL`.

---

## 2. `FEAT-COLL-02` — Thu thập dữ liệu bằng Website Crawler & Quét định kỳ

### Identification
- **Feature ID:** `FEAT-COLL-02`
- **Feature Name:** Website Crawler (URL thủ công, Bộ lọc khả thi & Quét phát hiện thay đổi)
- **Module:** Data Collection (`COLL-003`, `COLL-001`)
- **Priority:** Should Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose (`OQ-08`):** Kiến trúc crawler local-first nâng cao hỗ trợ nhiều website qua từng adapter riêng (nhập URL thủ công, crawl trang danh sách nơi được phép, quét định kỳ phát hiện thay đổi & thông báo, xử lý hàng đợi queue, giới hạn concurrency/tài nguyên, pause/resume/cancel job, cấu hình trạng thái từng website).
- **Safety & Compliance:** Tuân thủ nghiêm Terms of Service & chính sách truy cập từng website; **không** vượt CAPTCHA, giới hạn đăng nhập hay cơ chế anti-bot; đánh giá tính khả thi riêng từng website; **không** tự kết luận BĐS đã bán; **không** tự ghi đè dữ liệu đã xác minh.
- **User Goal:** Dán URL để lấy nhanh 1 BĐS, chạy bộ lọc cho nguồn khả thi, và nhận cảnh báo khi tin gốc thay đổi.
- **Expected Outcome:** Dữ liệu bóc tách sạch vào `SourceRecord`; biến động định kỳ tạo cảnh báo mà không tự sửa trạng thái thực tế.

### Inputs
- **Required Fields:** `ExternalUrl` (chế độ URL thủ công) HOẶC `SourceId` + `FilterConfig` (chế độ bộ lọc).
- **Validation Rules:** URL đúng định dạng `http(s)://...`; nguồn phải đang hoạt động (`IsActive = true`).

### Processing
- **Business Logic:** Tạo `CrawlJob` → Gửi yêu cầu lấy trang → Bóc tách dữ liệu vào `RawPayload` → Chuẩn hóa sang `NormalizedPayload` → Chạy `FEAT-DUP-01`.
- **Decision Rules (Quét định kỳ `PERIODIC_CHECK`):** So sánh dữ liệu mới lấy từ `ExternalUrl` với `NormalizedPayload` gần nhất. Nếu đổi giá hoặc URL trả về lỗi/mất tin → Ghi `SourceChangeLog` và tạo `Notification (CRAWLER_CHANGE)`. **Tuyệt đối không tự động đổi `Property.Status`** (`BR-PROP-04`).

### Outputs
- **Results:** `SourceRecord`, `CrawlJob`, `CrawlResult`, `SourceChangeLog`.
- **Notifications:** Cảnh báo biến động tại `NOTI-001` và Action Center (`DASH-001`).
- **Error Messages:** *"Không thể thu thập từ URL này (bị chặn/thay đổi cấu trúc/404). Vui lòng nhập thủ công."* (`EC-04`, `EC-05`).

### User Interactions
- **Available Actions:** Dán URL & Thu thập, Xem trước & Sửa trước khi lưu, Chạy bộ lọc, Xem lịch sử chạy, Đánh dấu đã xem cảnh báo.

### Business Rules
- Tuân thủ `BR-COLL-02`, `BR-PROP-04`, `NFR-REL-01`. Lỗi crawler không được làm ảnh hưởng chức năng cục bộ.

### Acceptance Criteria
- **Given** BĐS có `ExternalUrl` giá 8 tỷ, **When** crawler định kỳ phát hiện giá trên web đổi thành 7.5 tỷ, **Then** hệ thống ghi `SourceChangeLog`, tạo thông báo tại `NOTI-001`, và giữ nguyên `Property.PriceVnd = 8 tỷ` cho đến khi người dùng tự xác nhận cập nhật.

---

## 3. `FEAT-SRC-01` — Quản lý Nguồn dữ liệu (Source Management)

### Identification
- **Feature ID:** `FEAT-SRC-01`
- **Feature Name:** Quản lý Source Profile, Độ tin cậy & Lịch sử thu thập
- **Module:** Source Management (`SRC-001`, `SRC-002`, `SRC-003`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Theo dõi chất lượng từng nguồn cung cấp BĐS để ưu tiên nguồn đáng tin cậy.
- **User Goal:** Tạo, cập nhật hồ sơ nguồn, chấm điểm tin cậy và xem lịch sử thu thập của nguồn đó.
- **Expected Outcome:** Danh sách Source Profile rõ ràng, liên kết chặt chẽ với `SourceRecord` và `CrawlJob`.

### Inputs
- **Required Fields:** `Name` (String), `SourceType` (Enum), `TrustScore` (Integer 1–5).
- **Optional Fields:** `Notes`, `IsActive` (Boolean).

### Processing
- **Business Logic:** Lưu `PropertySource`; trên `SRC-002` tổng hợp số lượng BĐS đã cung cấp và danh sách `CrawlJob` gần nhất của nguồn.

### Outputs
- **Results:** Bản ghi `PropertySource` và thống kê thu thập theo nguồn.

### User Interactions
- **Available Actions:** Tạo mới, Sửa, Đánh dấu ngưng hoạt động (Soft Delete/Inactive), Xem danh sách BĐS thuộc nguồn.
- **Delete:** Không xóa cứng nguồn đã có `SourceRecord` để giữ vết dữ liệu.

### Business Rules
- Tuân thủ `BR-SRC-01`, `BR-SRC-02`, `BR-SRC-03`.

### Acceptance Criteria
- **Given** người dùng mở `SRC-002` của một nguồn, **When** cập nhật `TrustScore` từ 3 lên 5, **Then** điểm tin cậy mới được lưu và hiển thị trên `SRC-001` và `PROP-002`.

---

## 4. `FEAT-DUP-01` — Phát hiện & Xử lý trùng lặp (Duplicate Detection)

### Identification
- **Feature ID:** `FEAT-DUP-01`
- **Feature Name:** Phát hiện trùng lặp, Tự động gộp & Hàng đợi duyệt trùng
- **Module:** Data Collection (`COLL-004`, `COLL-005`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Ngăn chặn dữ liệu rác và tin đăng trùng lặp từ nhiều nguồn mà không làm mất thông tin quan trọng.
- **User Goal:** Tự động gộp các bản ghi chắc chắn trùng và tự tay đối chiếu các bản ghi nghi ngờ trùng.
- **Expected Outcome:** Mỗi BĐS thực tế chỉ có 1 hồ sơ `Property` duy nhất, liên kết với toàn bộ các `SourceRecord` liên quan.

### Inputs
- **Required Fields:** `SourceRecord.NormalizedPayload` của bản ghi mới và tập `Property` hiện có.

### Processing
- **Calculation (`OQ-07`):** Đánh giá độ tương đồng trên đa trường (địa chỉ, đặc điểm, giá, nguồn/liên hệ, URL, tiêu đề, mô tả — **giá không phải tiêu chí duy nhất**). *Lưu ý: Không tự bịa công thức hay ngưỡng định lượng chính xác; cần định nghĩa và kiểm chứng trước khi triển khai (`TQ-01`).*
- **Decision Rules (`BR-COLL-04`):**
  - **High confidence:** Tự động gộp (`AUTO_MERGED`), bảo toàn mọi `SourceRecord`, ghi lịch sử gộp và hỗ trợ **Undo Merge**, **không bao giờ ghi đè dữ liệu đã xác minh bằng dữ liệu crawler chưa xác minh**.
  - **Medium confidence:** Cảnh báo & đẩy vào `COLL-004` chờ người dùng xác nhận (`PENDING_REVIEW`).
  - **Low confidence:** Giữ riêng biệt (`NEW`).

### Outputs
- **Results:** BĐS được gộp tự động hoặc xuất hiện trong hàng đợi `COLL-004` để người dùng duyệt trên `COLL-005`.
- **Notifications:** Badge số lượng chờ duyệt tại Sidebar và thông báo tại `NOTI-001`.

### User Interactions
- **Available Actions (`COLL-005`):** So sánh song song 2 hồ sơ, Chọn trường giữ lại khi gộp, Xác nhận *Gộp hồ sơ*, hoặc chọn *Giữ riêng biệt* (tạo `Property` mới).

### Business Rules
- Tuân thủ `BR-COLL-03`, `BR-COLL-04`, `BR-COLL-05`, `BR-COLL-06`.

### Acceptance Criteria
- **Given** bản ghi mới có `DuplicateScore` nằm trong khoảng nghi ngờ, **When** hoàn tất thu thập, **Then** bản ghi không tự động ghi đè `Property` cũ mà xuất hiện tại `COLL-004` để người dùng duyệt trên `COLL-005`.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Đặc tả chức năng chi tiết cho Data Collection, Source Management và Duplicate Detection. |

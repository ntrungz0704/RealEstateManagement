# PROPERTY, SEARCH, SHORTLIST & BACKUP SPECIFICATION

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ với `OQ-02`, `OQ-05`, `OQ-06`, `OQ-09`, `OQ-10`)

---

## 1. `FEAT-PROP-01` — Quản lý hồ sơ BĐS (Property Management)

### Identification
- **Feature ID:** `FEAT-PROP-01`
- **Feature Name:** Quản lý hồ sơ BĐS (CRUD, Custom Fields & Change History)
- **Module:** Property Management (`PROP-001`, `PROP-002`, `PROP-003`, `SET-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Lưu trữ tập trung và chuẩn hóa toàn bộ thông tin nguồn hàng BĐS, ghi vết các biến động quan trọng.
- **User Goal:** Tạo mới, cập nhật, theo dõi trạng thái và tra cứu lịch sử thay đổi của từng BĐS.
- **Expected Outcome:** Kho BĐS sạch, đầy đủ trường cố định, ghi chú và trường tùy chỉnh, có lịch sử thay đổi minh bạch.

### Inputs
- **Required Fields:** `Title` (String, min 3), `TransactionType` (Enum: `SALE`/`RENT`), `PropertyTypeCode` (mở rộng qua `PropertyTypeConfig`, 12 loại mặc định theo `OQ-05`), `AvailabilityStatus` (6 trạng thái: `Mới thu thập`, `Đang bán`, `Đang cho thuê`, `Tạm ngưng`, `Đã giao dịch`, `Không khả dụng`), `VerificationStatus` (4 trạng thái độc lập: `Chưa xác minh`, `Đang xác minh`, `Đã xác minh`, `Cần xác minh lại`).
- **Optional Fields:** `PriceVnd` (Decimal >= 0, validate theo ngữ cảnh `SALE`/`RENT`), `AreaSqm` (Decimal > 0), `PropertyLocation`, `Notes` (Text), `PropertyFeature[]` (Custom Fields), `PropertyMedia[]` (nhiều ảnh BĐS & file PDF/tài liệu cơ bản có phân loại — lưu file tại thư mục cục bộ tách biệt, lưu metadata/đường dẫn trong SQLite theo `OQ-02`), `SourceId` (UUID).
- **Data Types & Validation Rules:** Theo `DATA_DICTIONARY.md` mục 1.1–1.3. Giá phải là số không âm; diện tích > 0; Custom Field kiểm tra theo `ValueType`.

### Processing
- **Business Logic:** Tự động sinh `Code` (ví dụ `BDS-0001`) nếu tạo mới; chuẩn hóa chuỗi địa chỉ và số VND/m²; kích hoạt kiểm tra trùng lặp (`FEAT-DUP-01`) khi tạo mới.
- **Calculation:** Tính đơn giá/m² (`PriceVnd / AreaSqm`) để hiển thị tham khảo khi cả hai giá trị đều có.
- **Decision Rules:** Nếu người dùng thay đổi `PriceVnd`, `Status` hoặc `OverallVerificationStatus`, tự động ghi 1 bản ghi vào `PropertyHistory`.
- **Data Transformation:** Trim khoảng trắng, chuẩn hóa đơn vị tiền tệ về VND nguyên.

### Outputs
- **Results:** Bản ghi `Property`, `PropertyLocation`, `PropertyFeature` và `PropertyHistory` (nếu có thay đổi quan trọng).
- **Status:** `AVAILABLE` (mặc định khi tạo mới), `OverallVerificationStatus = UNVERIFIED`.
- **Notifications:** Toast thông báo lưu thành công; cảnh báo nếu phát hiện nghi ngờ trùng.
- **Error Messages:** Hiển thị lỗi cụ thể ngay dưới từng trường sai định dạng hoặc thiếu dữ liệu bắt buộc.

### User Interactions
- **Available Actions:** Tạo mới, Xem chi tiết, Chỉnh sửa, Đổi trạng thái, Lưu trữ (Soft Delete), Xem lịch sử thay đổi.
- **Confirmation:** Yêu cầu xác nhận trước khi xóa mềm (Soft Delete) hoặc thoát form khi có thay đổi chưa lưu.
- **Cancel:** Đóng Modal/Drawer `PROP-003` và giữ nguyên dữ liệu cũ.
- **Edit:** Chỉnh sửa trực tiếp từ `PROP-002`.
- **Delete:** Áp dụng **Soft Delete** (`DeletedAt`), không xóa cứng để bảo toàn lịch sử `PropertyRecommendation` và `PropertyHistory`.

### Business Rules
- **Điều kiện thực hiện:** Đã đăng nhập (`AUTH-001`).
- **Điều kiện từ chối:** Thiếu trường bắt buộc hoặc sai kiểu dữ liệu.
- **Trạng thái:** Tuân thủ `BR-PROP-01`, `BR-PROP-03`, `BR-PROP-05`.
- **Quy tắc xử lý ngoại lệ:** Khi BĐS chuyển sang `UNAVAILABLE` / `SOLD_RENTED`, loại khỏi kết quả `Property Matching` mới nhưng giữ nguyên lịch sử giới thiệu cũ (`EC-07`).

### Acceptance Criteria
- **Given** người dùng đang ở `PROP-001`, **When** tạo mới BĐS với đầy đủ trường bắt buộc và giá `8000000000`, **Then** hệ thống lưu BĐS, hiển thị giá `8.000.000.000 ₫` và gán mã `BDS-*`.
- **Given** BĐS đã tồn tại, **When** người dùng đổi `PriceVnd` từ `8 tỷ` sang `7.8 tỷ`, **Then** hệ thống lưu giá mới và ghi 1 dòng vào `PropertyHistory` với giá cũ, giá mới và thời gian.

---

## 2. `FEAT-PROP-02` — Xác minh BĐS (Property Verification)

### Identification
- **Feature ID:** `FEAT-PROP-02`
- **Feature Name:** Xác minh hồ sơ BĐS tổng thể và theo nhóm thông tin
- **Module:** Property Management (`PROP-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Kiểm soát độ tin cậy của từng nhóm dữ liệu BĐS trước khi tư vấn cho khách hàng.
- **User Goal:** Đánh dấu nhóm thông tin nào đã kiểm chứng, nhóm nào chưa hoặc có vấn đề.
- **Expected Outcome:** Trạng thái xác minh minh bạch trên từng hồ sơ BĐS và lọc được trên danh sách.

### Inputs
- **Required Fields:** `PropertyId` (UUID), `VerificationGroup` (String), `Status` (Enum: `UNVERIFIED`, `VERIFIED`, `ISSUE_FOUND`).
- **Optional Fields:** `Note` (Text), `OverallVerificationStatus` (Enum: `UNVERIFIED`, `PARTIAL`, `VERIFIED`).
- **Validation Rules:** `VerificationGroup` duy nhất trên mỗi `PropertyId`.

### Processing
- **Business Logic:** Lưu trạng thái xác minh từng nhóm và cập nhật `VerifiedAt` = thời điểm hiện tại.
- **Decision Rules:** Nếu tất cả nhóm đều `VERIFIED` → đề xuất `OverallVerificationStatus = VERIFIED`; nếu có ít nhất 1 nhóm `VERIFIED` → `PARTIAL`; người dùng vẫn có quyền xác nhận trạng thái tổng thể cuối cùng. Ghi thay đổi vào `PropertyHistory`.

### Outputs
- **Results:** Bản ghi `PropertyVerification` và cập nhật `Property.OverallVerificationStatus`.
- **Notifications:** Thông báo cập nhật xác minh thành công.
- **Error Messages:** Báo lỗi nếu lưu thất bại.

### User Interactions
- **Available Actions:** Cập nhật trạng thái từng nhóm, Thêm ghi chú kiểm chứng, Cập nhật trạng thái tổng thể.
- **Confirmation / Cancel / Edit / Delete:** Chỉnh sửa trực tiếp trên tab *Xác minh* của `PROP-002`; không xóa bản ghi xác minh (chỉ chuyển trạng thái).

### Business Rules
- Tuân thủ `BR-PROP-02`, `BR-PROP-03`, `BR-PROP-06`. **6 nhóm xác minh chuẩn (`OQ-09`):** (1) Địa chỉ/vị trí, (2) Giá bán/thuê, (3) Diện tích/đặc điểm, (4) Pháp lý, (5) Ảnh/hiện trạng, (6) Chủ/nguồn. `VerificationStatus` độc lập hoàn toàn với `AvailabilityStatus`.

### Acceptance Criteria
- **Given** người dùng mở tab *Xác minh* của `PROP-002`, **When** đánh dấu nhóm *Pháp lý* là `VERIFIED` và lưu, **Then** thời điểm `VerifiedAt` được ghi nhận, `PropertyHistory` lưu vết thay đổi và trạng thái tổng thể cập nhật tương ứng.

---

## 3. `FEAT-PROP-03` — Tìm kiếm & Lọc BĐS (Property Search)

### Identification
- **Feature ID:** `FEAT-PROP-03`
- **Feature Name:** Tìm kiếm nâng cao, Bộ lọc đa tiêu chí & Tìm kiếm ngôn ngữ tự nhiên
- **Module:** Property Search (`PROP-001`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Giúp truy xuất nhanh BĐS phù hợp từ kho dữ liệu lớn.
- **User Goal:** Tìm BĐS bằng câu tiếng Việt tự nhiên hoặc kết hợp nhiều bộ lọc chi tiết.
- **Expected Outcome:** Danh sách kết quả chính xác, phản hồi nhanh, hỗ trợ sắp xếp và giữ ngữ cảnh khi quay lại.

### Inputs
- **Optional Fields:** `QueryText` (String — từ khóa hoặc câu tiếng Việt tự nhiên), `TransactionType`, `PropertyTypes[]`, `Province/District/Ward`, `MinPriceVnd`, `MaxPriceVnd`, `MinAreaSqm`, `MaxAreaSqm`, `Status[]`, `VerificationStatus[]`, `SourceId`, `CustomFieldFilters`, `SortBy`.
- **Validation Rules:** `MinPriceVnd <= MaxPriceVnd`; `MinAreaSqm <= MaxAreaSqm`.

### Processing
- **Business Logic (`OQ-06`):** Luồng 4 bước: (1) Người dùng nhập câu tiếng Việt tự nhiên → (2) **Local Vietnamese rule-based parser** (không AI API, không Local LLM) chuyển thành bộ lọc có cấu trúc (loại giao dịch, loại hình, vị trí, giá, diện tích, phòng ngủ...) → (3) Người dùng xem lại & xác nhận bộ lọc → (4) Hệ thống thực thi tìm kiếm trên `Property` (loại trừ `DeletedAt != null`, tôn trọng `SALE`/`RENT`). Kiến trúc tách adapter để mở rộng AI sau này.
- **Decision Rules:** Nếu không bóc tách được tiêu chí cấu trúc từ `QueryText` → fallback sang tìm kiếm toàn văn (full-text) trên `Title`, `FullAddress`, `Code`, `Notes`.

### Outputs
- **Results:** Danh sách `Property` phân trang + hiển thị các chip bộ lọc đã nhận diện để người dùng kiểm tra/xóa nhanh.
- **Error Messages:** Cảnh báo khi khoảng giá/diện tích ngược (`Min > Max`).

### User Interactions
- **Available Actions:** Nhập tìm kiếm, Chọn bộ lọc, Xóa từng chip bộ lọc, Đặt lại tất cả (Reset), Sắp xếp, Mở chi tiết `PROP-002`, Thêm vào Shortlist.

### Business Rules
- Không hiển thị BĐS đã xóa mềm (`DeletedAt != null`). Giá nhập tìm kiếm theo định dạng VND Việt Nam (`BR-PROP-05`).

### Acceptance Criteria
- **Given** kho có BĐS tại Quận 7 giá 7.5 tỷ và 9 tỷ, **When** người dùng nhập *"nhà phố quận 7 dưới 8 tỷ"*, **Then** hệ thống nhận diện bộ lọc `Quận 7`, `<= 8 tỷ`, hiển thị chip bộ lọc tương ứng và trả về căn 7.5 tỷ.

---

## 4. `FEAT-SHRT-01` — Shortlist & So sánh BĐS

### Identification
- **Feature ID:** `FEAT-SHRT-01`
- **Feature Name:** Yêu thích, Quản lý Shortlist & So sánh song song
- **Module:** Shortlist (`SHRT-001`, `SHRT-002`, `SHRT-003`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Gom nhóm các BĐS tiềm năng và so sánh trực quan để ra quyết định hoặc tư vấn khách.
- **User Goal:** Lưu BĐS yêu thích, phân loại thành danh sách và đặt 2+ BĐS cạnh nhau để đối chiếu.
- **Expected Outcome:** So sánh nhanh giá, diện tích, đơn giá/m², khu vực, xác minh và ghi chú.

### Inputs
- **Required Fields:** `Shortlist.Name` (String), `PropertyId` (UUID).
- **Optional Fields:** `CustomerId` (UUID), `Description`, `ComparisonNote`.
- **Validation Rules:** Tối thiểu 2 BĐS để mở màn hình so sánh `SHRT-002`; 1 BĐS không trùng trong cùng 1 Shortlist.

### Processing
- **Business Logic:** Tạo/cập nhật `Favorite`, `Shortlist`, `ShortlistItem`. Khi so sánh, truy xuất song song các trường cố định, đơn giá/m², trạng thái xác minh và Custom Fields chung.

### Outputs
- **Results:** Danh sách Shortlist (`SHRT-001`) và bảng so sánh (`SHRT-002`).
- **Error Messages:** *"Vui lòng chọn tối thiểu 2 BĐS để so sánh."*

### User Interactions
- **Available Actions:** Đánh dấu Yêu thích, Tạo/Sửa/Xóa mềm Shortlist, Thêm/Gỡ BĐS khỏi Shortlist, So sánh, Giới thiệu nhanh cho khách (`REC-001`).

### Business Rules
- Tuân thủ `BR-CRM-07`.

### Acceptance Criteria
- **Given** người dùng đang ở `SHRT-001` có 3 BĐS, **When** chọn 2 BĐS và nhấn *So sánh*, **Then** mở `SHRT-002` hiển thị bảng đối chiếu song song các thông số chính.

---

## 5. `FEAT-BKP-01` — Sao lưu & Khôi phục dữ liệu (Backup & Recovery)

### Identification
- **Feature ID:** `FEAT-BKP-01`
- **Feature Name:** Sao lưu tự động/thủ công và Khôi phục dữ liệu
- **Module:** Backup (`SET-001`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Bảo vệ an toàn tuyệt đối dữ liệu kinh doanh trong mô hình Local-first.
- **User Goal:** Tạo bản sao lưu theo lịch hoặc tức thì và khôi phục lại khi có sự cố.
- **Expected Outcome:** Dữ liệu được sao lưu có kiểm chứng toàn vẹn (checksum) và khôi phục an toàn.

### Inputs
- **Required Fields:** `BackupType` (`AUTO_DAILY`/`MANUAL`), `BackupDirectory` (thư mục cục bộ do người dùng chọn), `RetentionPolicy` (số ngày/số bản giữ lại), `FilePath` (khi Restore).
- **Optional Fields:** Tùy chọn mã hóa file backup (AES-256-GCM). *(Google Drive nằm ngoài MVP theo `OQ-10`)*.

### Processing
- **Business Logic:** Hỗ trợ **Backup tự động hàng ngày** và **Backup thủ công ngay**. Mỗi gói sao lưu bao gồm đầy đủ: **SQLite database snapshot**, **thư mục ảnh BĐS (`media/`)**, **thư mục tài liệu (`documents/`)** và **backup manifest** chứa SHA-256 checksum từng file. Lưu vào thư mục cục bộ do người dùng chọn, ghi `BackupRecord` và **tự động dọn dẹp bản quá hạn theo Retention Policy**.
- **Decision Rules (Restore):** Kiểm tra toàn vẹn manifest và checksum của DB + media/documents trước khi khôi phục; tạo `PRE_RESTORE` snapshot (DB + media/documents hiện tại); khôi phục theo thứ tự (tạm dừng ghi → SQLite → media/documents → đối chiếu tham chiếu). Nếu DB hỏng/thiếu thì hủy toàn bộ Restore; nếu media/documents hỏng/thiếu thì báo lỗi rõ ràng, không báo thành công giả.

### Outputs
- **Results:** File sao lưu cục bộ + bản ghi `BackupRecord` (`COMPLETED`/`FAILED`).
- **Notifications:** Thông báo kết quả sao lưu/khôi phục tại `NOTI-001`.
- **Error Messages:** *"File sao lưu không hợp lệ hoặc bị hỏng. Dữ liệu hiện tại được giữ nguyên."*

### User Interactions
- **Available Actions:** Sao lưu ngay, Cấu hình lịch tự động, Chọn bản sao lưu để Khôi phục.
- **Confirmation:** Bắt buộc hộp thoại xác nhận 2 bước trước khi thực hiện Restore.

### Business Rules
- Tuân thủ `BR-OPS-03`, `BR-OPS-04`, `NFR-BKP-01`.

### Acceptance Criteria
- **Given** người dùng ở `SET-001`, **When** chọn một bản sao lưu hợp lệ và xác nhận Khôi phục, **Then** hệ thống tạo bản `PRE_RESTORE`, khôi phục dữ liệu đúng trạng thái bản sao lưu và thông báo thành công.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Đặc tả chức năng chi tiết cho Property Management, Verification, Search, Shortlist và Backup. |

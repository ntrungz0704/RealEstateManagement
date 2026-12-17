# CUSTOMER CRM, RECOMMENDATION & INTERACTION SPECIFICATION

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ với `OQ-01`: Pipeline 7 bước thủ công, `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản trong MVP; loại trừ Facebook/Zalo, Calendar nâng cao, Automation nâng cao)

---

## 1. `FEAT-CRM-01` — Quản lý Khách hàng (Customer Management)

### Identification
- **Feature ID:** `FEAT-CRM-01`
- **Feature Name:** Quản lý hồ sơ khách hàng, Nguồn khách & Pipeline
- **Module:** Customer CRM (`CRM-001`, `CRM-002`, `CRM-003`, `CRM-004`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Lưu trữ tập trung thông tin liên hệ, nguồn khách và tiến trình chăm sóc từng khách hàng.
- **User Goal:** Tạo mới, nhập từ Excel/CSV, tìm kiếm và theo dõi giai đoạn chăm sóc khách hàng.
- **Expected Outcome:** Danh sách khách hàng rõ ràng, dễ lọc theo Pipeline và nguồn khách.

### Inputs
- **Required Fields:** `FullName` (String, min 2), `PipelineStage` (Enum, mặc định `NEW`).
- **Optional Fields:** `Phone` (định dạng SĐT VN), `Email` (valid email), `LeadSource` (String), `Notes` (Text).
- **Validation Rules:** Kiểm tra định dạng SĐT/Email; kiểm tra cảnh báo trùng SĐT (`UF-10`).

### Processing
- **Business Logic:** Lưu `Customer`; hỗ trợ import hàng loạt từ Excel/CSV (`CRM-004`) tương tự cơ chế ánh xạ cột; cập nhật `UpdatedAt`.
- **Decision Rules:** Nếu `Phone` đã tồn tại ở khách hàng khác chưa bị xóa mềm → hiển thị cảnh báo mềm (Soft Warning) cho phép mở hồ sơ cũ hoặc tiếp tục lưu mới.

### Outputs
- **Results:** Bản ghi `Customer` hiển thị trên `CRM-001` và `CRM-002`.
- **Error Messages:** Báo lỗi ngay tại trường nếu thiếu `FullName` hoặc sai định dạng SĐT/Email.

### User Interactions
- **Available Actions:** Tạo mới, Import Excel/CSV, Tìm kiếm/Lọc theo `PipelineStage` & `LeadSource`, Chỉnh sửa, Chuyển giai đoạn Pipeline, Xóa mềm (Soft Delete).
- **Delete:** Áp dụng Soft Delete (`DeletedAt`) để bảo toàn lịch sử tương tác và giới thiệu BĐS.

### Business Rules
- Tuân thủ `BR-CRM-01`, `BR-CRM-02` (`OQ-01`): Áp dụng đủ **Customer Pipeline 7 bước** (cập nhật thủ công), **nguồn khách thủ công (dropdown/tag)**, **ViewingAppointment cơ bản**, và **Task & Reminder cơ bản** ngay trong MVP. Loại trừ tích hợp Facebook/Zalo, Calendar nâng cao và Automation nâng cao.

### Acceptance Criteria
- **Given** người dùng ở `CRM-001`, **When** tạo mới khách hàng với tên và SĐT hợp lệ, **Then** hồ sơ được lưu với trạng thái mặc định `NEW` và mở được trên `CRM-002`.

---

## 2. `FEAT-CRM-02` — Quản lý Nhu cầu Khách hàng (Customer Requirements)

### Identification
- **Feature ID:** `FEAT-CRM-02`
- **Feature Name:** Lưu trữ và cập nhật tiêu chí nhu cầu BĐS của khách hàng
- **Module:** Customer CRM (`CRM-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Cấu trúc hóa nhu cầu mua/thuê của khách hàng để làm đầu vào cho thuật toán `Property Matching`.
- **User Goal:** Ghi nhận chính xác khu vực, ngân sách, diện tích, loại hình và yêu cầu đặc biệt của khách.
- **Expected Outcome:** Nhu cầu khách hàng được lưu có cấu trúc và kích hoạt cập nhật kết quả Matching ngay lập tức.

### Inputs
- **Required Fields:** `CustomerId` (UUID), `TransactionType` (`SALE`/`RENT`).
- **Optional Fields:** `PropertyTypes[]`, `TargetAreas[]`, `MinPriceVnd`, `MaxPriceVnd`, `MinAreaSqm`, `MaxAreaSqm`, `SpecialNotes`, `IsActive`.
- **Validation Rules:** `MinPriceVnd <= MaxPriceVnd`; `MinAreaSqm <= MaxAreaSqm`; giá trị số >= 0.

### Processing
- **Business Logic:** Lưu `CustomerRequirement`; khi khách hàng thay đổi nhu cầu (`EC-08`), cập nhật bản ghi đang `IsActive = true` (hoặc tạo nhu cầu mới) và tự động làm mới kết quả `FEAT-MATCH-01`.

### Outputs
- **Results:** Bản ghi `CustomerRequirement` cập nhật; danh sách BĐS phù hợp trên tab Matching tự động phản ánh tiêu chí mới.

### User Interactions
- **Available Actions:** Thêm nhu cầu, Chỉnh sửa nhu cầu, Bật/Tắt trạng thái `IsActive`.

### Business Rules
- Một khách hàng có thể có nhiều nhu cầu (`1:N`), nhưng chỉ các nhu cầu `IsActive = true` mới tham gia tính `Property Matching`.

### Acceptance Criteria
- **Given** khách hàng đang có nhu cầu ngân sách 5–7 tỷ, **When** người dùng sửa `MaxPriceVnd` lên 9 tỷ và lưu, **Then** tab *BĐS phù hợp* tự động cập nhật bao gồm các BĐS trong khoảng 7–9 tỷ.

---

## 3. `FEAT-REC-01` — Giới thiệu BĐS & Phản hồi (Property Recommendation)

### Identification
- **Feature ID:** `FEAT-REC-01`
- **Feature Name:** Quản lý BĐS đã giới thiệu, Lịch sử xem nhà & Phản hồi
- **Module:** Property Recommendation (`REC-001`, `CRM-002`, `PROP-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Kiểm soát quan hệ N–N giữa Khách hàng và BĐS, tránh giới thiệu trùng và lưu lại phản hồi thực tế sau khi xem nhà.
- **User Goal:** Ghi nhận đã giới thiệu BĐS nào cho khách nào và cập nhật phản hồi của khách.
- **Expected Outcome:** Tra cứu được 2 chiều: từ Khách hàng thấy danh sách BĐS đã giới thiệu; từ BĐS thấy danh sách khách đã được giới thiệu.

### Inputs
- **Required Fields:** `CustomerId` (UUID), `PropertyId` (UUID), `RecommendedAt` (DateTime).
- **Optional Fields:** `FeedbackStatus` (`SENT`, `INTERESTED`, `VIEWED`, `REJECTED`), `FeedbackNote` (Text).

### Processing
- **Business Logic:** Kiểm tra xem cặp `(CustomerId, PropertyId)` đã từng được giới thiệu chưa; nếu đã có thì hiển thị cảnh báo trùng lặp (vẫn cho phép ghi nhận lại nếu người dùng xác nhận giới thiệu lại). Lưu `PropertyRecommendation`.

### Outputs
- **Results:** Bản ghi `PropertyRecommendation` hiển thị đồng thời tại tab *BĐS đã giới thiệu* (`CRM-002`) và tab *Khách hàng liên quan* (`PROP-002`).

### User Interactions
- **Available Actions:** Giới thiệu BĐS (`REC-001`), Cập nhật trạng thái phản hồi & ghi chú, Mở nhanh hồ sơ BĐS/Khách hàng tương ứng.

### Business Rules
- Tuân thủ `BR-CRM-03`, `BR-CRM-04`, `EC-10`.

### Acceptance Criteria
- **Given** BĐS A đã được giới thiệu cho Khách X, **When** người dùng giới thiệu tiếp BĐS A cho Khách Y, **Then** cả Khách X và Khách Y đều xuất hiện trong tab *Khách hàng liên quan* của BĐS A với trạng thái phản hồi độc lập.

---

## 4. `FEAT-INT-01` — Lịch sử Tương tác (Interaction History)

### Identification
- **Feature ID:** `FEAT-INT-01`
- **Feature Name:** Ghi nhận lịch sử liên hệ, tương tác & nhắc việc tiếp theo
- **Module:** Interaction History (`INT-001`, `CRM-002`)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

### Description
- **Business Purpose:** Lưu trữ đầy đủ ngữ cảnh trao đổi với khách hàng theo dòng thời gian để phục vụ chăm sóc liên tục.
- **User Goal:** Ghi chú nhanh sau mỗi cuộc gọi/tin nhắn/buổi gặp và đặt lịch nhắc chăm sóc tiếp theo.
- **Expected Outcome:** Dòng thời gian tương tác mạch lạc trên `CRM-002` và nhắc việc đồng bộ sang `NOTI-001` / `DASH-001`.

### Inputs
- **Required Fields:** `CustomerId` (UUID), `Channel` (`CALL`, `ZALO`, `FACEBOOK`, `MEETING`, `EMAIL`, `OTHER`), `InteractedAt` (DateTime), `Summary` (Text, non-empty).
- **Optional Fields:** `Outcome` (Text), `NextReminderTitle` (String), `NextReminderDueAt` (DateTime).
- **Validation Rules:** `Summary` không được để trống; nếu đặt nhắc việc thì `NextReminderDueAt` phải lớn hơn thời điểm hiện tại.

### Processing
- **Business Logic:** Lưu `CustomerInteraction`; nếu người dùng điền thông tin nhắc việc thì tự động tạo bản ghi `Reminder` liên kết với `CustomerId`.

### Outputs
- **Results:** Bản ghi tương tác mới xuất hiện trên đầu dòng thời gian của `CRM-002`; bản ghi `Reminder` (nếu có) xuất hiện trong Action Center khi đến hạn.

### User Interactions
- **Available Actions:** Thêm tương tác (`INT-001`), Chỉnh sửa ghi chú tương tác, Lọc theo kênh liên hệ.

### Business Rules
- Tuân thủ `BR-CRM-06`.

### Acceptance Criteria
- **Given** người dùng mở `INT-001` từ `CRM-002`, **When** nhập nội dung cuộc gọi và đặt lịch nhắc sau 3 ngày rồi lưu, **Then** tương tác hiển thị trên dòng thời gian của khách hàng và một `Reminder` mới được tạo đúng hạn.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Đặc tả chức năng chi tiết cho Customer Management, Customer Requirements, Recommendation và Interaction History. |

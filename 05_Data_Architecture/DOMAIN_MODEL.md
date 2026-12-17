# DOMAIN MODEL — Mô hình miền dữ liệu, Toàn vẹn & Vòng đời dữ liệu

> **Phiên bản:** v2.1  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đồng bộ 3 chiều với [ERD.md](./ERD.md) v2.1 và [DATA_DICTIONARY.md](./DATA_DICTIONARY.md) v2.1)

---

## A. DOMAIN MODEL — Các thực thể & Trách nhiệm

### 1. Property Domain (Miền Bất động sản)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **Property** | `MVP` | Thực thể trung tâm đại diện cho một BĐS duy nhất sau khi chuẩn hóa và xử lý trùng lặp. Lưu trường cố định (`TransactionType`: `SALE`/`RENT`, `PropertyTypeCode`, giá VND theo ngữ cảnh bán/thuê, diện tích, tiêu đề, ghi chú), **2 chiều trạng thái độc lập** (`AvailabilityStatus` 6 trạng thái & `VerificationStatus` 4 trạng thái), `CreatedAt`, `UpdatedAt`, `DeletedAt`. |
| **PropertyTypeConfig** | `MVP` | Danh mục loại hình BĐS mở rộng qua dữ liệu/cấu hình (`OQ-05`), khởi tạo sẵn 12 loại mặc định (Nhà ở, Đất, Thương mại, Công nghiệp, Khác) — không hardcode trên frontend. |
| **PropertyLocation** | `MVP` | Lưu thông tin địa lý chuẩn hóa của BĐS (tỉnh/thành, quận/huyện, phường/xã, đường, địa chỉ hiển thị, tọa độ nếu có). Quan hệ `1:1` với `Property`. |
| **PropertyFeature** | `MVP` | Lưu các thuộc tính mở rộng / **Custom Fields** (cặp key–value có định nghĩa kiểu dữ liệu) giúp linh hoạt mở rộng trường thông tin mà không cần sửa schema lõi. Quan hệ `1:N` với `Property`. |
| **PropertyMedia** | `MVP` (`OQ-02`) | Lưu metadata & đường dẫn tham chiếu cho **nhiều ảnh BĐS và tài liệu PDF/cơ bản có phân loại** (category: ảnh đại diện, nội thất, pháp lý, tài liệu khác). File nhị phân thực tế lưu trong thư mục cục bộ tách biệt, **không** lưu binary trong SQLite. |
| **PropertyVerification** | `MVP` (`OQ-09`) | Lưu kết quả **xác minh theo 6 nhóm thông tin** (*Địa chỉ/vị trí, Giá bán/thuê, Diện tích/đặc điểm, Pháp lý, Ảnh/hiện trạng, Chủ/nguồn*), trạng thái từng nhóm, ghi chú và thời điểm xác minh. Quan hệ `1:N` với `Property`. |
| **PropertyHistory** | `MVP` | Lưu vết **lịch sử thay đổi quan trọng** của BĐS (giá, `AvailabilityStatus`, `VerificationStatus`, sự kiện gộp trùng & **Undo Merge**). Dữ liệu chỉ ghi thêm (append-only). |

> **Hai Enum trạng thái độc lập của `Property` (không phải bảng/thực thể CSDL độc lập — `OQ-09`):**
> - **`AvailabilityStatus` (6 giá trị):** `NEWLY_COLLECTED` (*Mới thu thập*), `FOR_SALE` (*Đang bán*), `FOR_RENT` (*Đang cho thuê*), `ON_HOLD` (*Tạm ngưng*), `TRANSACTED` (*Đã giao dịch*), `UNAVAILABLE` (*Không khả dụng*).
> - **`VerificationStatus` (4 giá trị):** `UNVERIFIED` (*Chưa xác minh*), `IN_PROGRESS` (*Đang xác minh*), `VERIFIED` (*Đã xác minh*), `NEEDS_REVERIFICATION` (*Cần xác minh lại*).

### 2. Source Domain (Miền Nguồn hàng & Thu thập)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **PropertySource** | `MVP` | Đại diện cho **Source Profile** (cá nhân, môi giới, website công khai, file Excel/CSV, Public API). Lưu thông tin nguồn, mức độ tin cậy (`TrustScore` / `TrustLevel`), trạng thái hoạt động. |
| **SourceRecord** | `MVP` | Đại diện cho **một bản ghi dữ liệu gốc** thu thập từ một nguồn cụ thể (1 dòng Excel, 1 URL crawl, hoặc 1 lần nhập tay). **Phân biệt rõ với `Property`:** lưu riêng `RawPayload` (dữ liệu gốc chưa sửa) và `NormalizedPayload` (dữ liệu đã chuẩn hóa), `DuplicateConfidence` (`HIGH`, `MEDIUM`, `LOW` — `TQ-01` còn mở, không bịa công thức) và `DuplicateStatus` (`NEW`, `PENDING_REVIEW`, `AUTO_MERGED`, `MANUAL_MERGED`, `UNMERGED`, `REJECTED`). Một `Property` có thể liên kết `1:N` với nhiều `SourceRecord`. |
| **CrawlJob** | `MVP` | Đại diện cho một phiên chạy thu thập dữ liệu (`EXCEL_IMPORT`, `URL_CRAWL`, `LISTING_CRAWL`, `PERIODIC_CHECK`) với trạng thái hàng đợi (`QUEUED`, `RUNNING`, `PAUSED`, `CANCELLED`, `SUCCESS`, `PARTIAL`, `FAILED`), tổng số bản ghi xử lý/thành công/lỗi. |
| **CrawlResult** | `MVP` | Chi tiết kết quả từng mục trong `CrawlJob` (URL/dòng số mấy, trạng thái thành công/lỗi, mã lỗi/lý do, liên kết tới `SourceRecord` tạo ra). |
| **SourceChangeLog** | `MVP` | Ghi nhận biến động phát hiện bởi crawler định kỳ trên một `SourceRecord` (ví dụ: đổi giá trên web gốc, URL trả về 404). Chỉ dùng để sinh **cảnh báo (`Notification`)**, không tự động đổi `AvailabilityStatus` hay ghi đè dữ liệu đã xác minh. |

### 3. Customer Domain (Miền Khách hàng & CRM)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **Customer** | `MVP` | Hồ sơ khách hàng (họ tên, số điện thoại, email, nguồn khách, trạng thái Customer Pipeline, ghi chú). Hỗ trợ Soft Delete. |
| **CustomerRequirement** | `MVP` | Lưu tiêu chí nhu cầu BĐS của khách hàng (loại giao dịch, loại hình BĐS, khu vực, khoảng ngân sách VND, khoảng diện tích, yêu cầu khác). Một khách có thể có `1:N` nhu cầu (ví dụ nhu cầu hiện tại và nhu cầu cũ hoặc nhiều nhu cầu song song). |
| **CustomerInteraction** | `MVP` | Lưu lịch sử liên hệ và tương tác (`Interaction History`: kênh liên hệ, thời điểm, nội dung tóm tắt, kết quả). Quan hệ `1:N` với `Customer`. |
| **CustomerProperty** | `MVP` | Bảng liên kết **N–N** thể hiện mối quan tâm giữa Khách hàng và BĐS (mức độ quan tâm, trạng thái hiện tại, ghi chú riêng). |
| **PropertyRecommendation** | `MVP` | Lưu lịch sử **giới thiệu BĐS cho khách hàng** (ngày giới thiệu, trạng thái phản hồi, lý do từ chối/quan tâm, liên kết tới `Customer` và `Property`). Hỗ trợ quan hệ N–N (1 BĐS giới thiệu cho nhiều khách; 1 khách nhận nhiều BĐS). |
| **ViewingAppointment** | `MVP` (`OQ-01`) | Lưu lịch hẹn xem nhà cơ bản gắn với `Customer` và `Property` (thời gian hẹn, địa điểm, trạng thái hoàn thành/hủy, ghi chú sau khi xem). |
| **Task** | `MVP` (`OQ-01`) | Lưu công việc cần làm cơ bản (tiêu đề, hạn xử lý, trạng thái hoàn thành, tham chiếu tùy chọn tới `Customer` hoặc `Property`). |

### 4. Shortlist Domain (Miền Danh sách chọn lọc)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **Favorite** | `MVP` | Đánh dấu nhanh BĐS yêu thích của người dùng (quan hệ `1:1` theo từng BĐS trong hệ thống Single-user). |
| **Shortlist** | `MVP` | Danh sách gom nhóm BĐS theo mục đích hoặc gắn tùy chọn với một `Customer` để phục vụ tư vấn và so sánh song song. |
| **ShortlistItem** | `MVP` | Phần tử liên kết `N–N` giữa `Shortlist` và `Property`, kèm thứ tự hiển thị và ghi chú so sánh. |

### 5. Supporting Domain (Miền Hỗ trợ vận hành)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **UserAccount** | `MVP` | Tài khoản quản lý duy nhất (Single-user): tên đăng nhập, mật khẩu đã băm (`PasswordHash`), lần đăng nhập cuối. |
| **Notification** | `MVP` | Thông báo tập trung trong Notification Center (cảnh báo thay đổi từ `SourceChangeLog`, bản ghi nghi ngờ trùng từ `SourceRecord`, nhắc việc đến hạn từ `Reminder`). |
| **Reminder** | `MVP` (`OQ-01`) | Nhắc việc theo thời hạn (tiêu đề, hạn xử lý `DueAt`, trạng thái hoàn thành, tham chiếu tùy chọn tới `Task`, `Customer` hoặc `Property`). |
| **SystemSetting** | `MVP` | Cấu hình cục bộ của hệ thống (ngôn ngữ mặc định, lịch backup tự động, thư mục backup, định nghĩa Custom Fields). |
| **BackupRecord** | `MVP` | Lưu lịch sử các bản sao lưu tự động và thủ công (thời điểm, loại backup, đường dẫn thư mục & manifest, dung lượng, trạng thái, SHA-256 checksum kiểm tra toàn vẹn). |
| **Attachment** | `Future` | Hệ thống tệp đính kèm dùng chung cho nhiều thực thể ngoài `PropertyMedia` (ví dụ: đính kèm cho Khách hàng, Giao dịch ở giai đoạn mở rộng). *(Lưu ý: Ảnh & tài liệu PDF/cơ bản của BĐS thuộc MVP thông qua `PropertyMedia` theo `OQ-02` đã `RESOLVED`)*. |

### 6. Future Scope Entities (Không triển khai trong MVP) `[Confirmed — Future]`
- **Marketing Domain `[Future]`:** `MarketingPost`, `MarketingTemplate`, `MarketingMetricLog`, `MediaAsset`.
- **Transaction Domain `[Future]`:** `Transaction`, `TransactionPayment`, `TransactionExpense`, `Commission`.
- **Document Domain `[Future]`:** `Document`, `DocumentVersion`, `DocumentReference`.

---

## D. DATA INTEGRITY RULES (Quy tắc toàn vẹn dữ liệu)

### 1. Khóa chính (Primary Keys)
- Hầu hết thực thể sử dụng khóa chính định danh duy nhất `Id` (kiểu `UUID`). Ngoại lệ có chủ đích là 2 bảng cấu hình/danh mục dùng khóa tự nhiên kiểu `String`: `PropertyTypeConfig.Code` và `SystemSetting.Key`.

### 2. Khóa ngoại & Quan hệ tham chiếu (Foreign Keys)
- `Property.PropertyTypeCode` → `PropertyTypeConfig.Code` (`N:1`, required).
- `PropertyLocation.PropertyId` → `Property.Id` (`1:1`, required, unique).
- `PropertyFeature.PropertyId` → `Property.Id` (`N:1`, required).
- `PropertyMedia.PropertyId` → `Property.Id` (`N:1`, required).
- `PropertyVerification.PropertyId` → `Property.Id` (`N:1`, required).
- `PropertyHistory.PropertyId` → `Property.Id` (`N:1`, required).
- `SourceRecord.SourceId` → `PropertySource.Id` (`N:1`, required).
- `SourceRecord.PropertyId` → `Property.Id` (`N:0..1`, nullable khi đang `PENDING_REVIEW` hoặc `REJECTED`).
- `CrawlJob.SourceId` → `PropertySource.Id` (`N:1`, required).
- `CrawlResult.CrawlJobId` → `CrawlJob.Id` (`N:1`, required); `CrawlResult.SourceRecordId` → `SourceRecord.Id` (`0..1:0..1`, nullable).
- `SourceChangeLog.SourceRecordId` → `SourceRecord.Id` (`N:1`, required).
- `CustomerRequirement.CustomerId` → `Customer.Id` (`N:1`, required).
- `CustomerInteraction.CustomerId` → `Customer.Id` (`N:1`, required).
- `CustomerProperty.CustomerId` → `Customer.Id` (`N:1`, required); `CustomerProperty.PropertyId` → `Property.Id` (`N:1`, required).
- `PropertyRecommendation.CustomerId` → `Customer.Id` (`N:1`, required); `PropertyRecommendation.PropertyId` → `Property.Id` (`N:1`, required).
- `ViewingAppointment.CustomerId` → `Customer.Id` (`N:1`, required); `ViewingAppointment.PropertyId` → `Property.Id` (`N:1`, required).
- `Task.CustomerId` → `Customer.Id` (`N:1`, nullable); `Task.PropertyId` → `Property.Id` (`N:1`, nullable).
- `Reminder.TaskId` → `Task.Id` (`N:1`, nullable); `Reminder.CustomerId` → `Customer.Id` (`N:1`, nullable); `Reminder.PropertyId` → `Property.Id` (`N:1`, nullable).
- `Shortlist.CustomerId` → `Customer.Id` (`N:1`, nullable).
- `ShortlistItem.ShortlistId` → `Shortlist.Id` (`N:1`, required); `ShortlistItem.PropertyId` → `Property.Id` (`N:1`, required).
- `Favorite.PropertyId` → `Property.Id` (`0..1:1`, required, unique).
- **Tham chiếu đa hình (Polymorphic Reference — không phải FK quan hệ):** `Notification.(ReferenceType, ReferenceId)` trỏ logic tới `Reminder`, `SourceChangeLog`, `SourceRecord` hoặc `BackupRecord` (tầng ứng dụng kiểm soát tham chiếu, không tạo cột `ReminderId` hay FK vật lý).

### 3. Ràng buộc duy nhất (Unique Constraints)
- `PropertyLocation.PropertyId`: Unique (`1:1`).
- `PropertyVerification(PropertyId, VerificationGroup)`: Unique cho mỗi nhóm thông tin xác minh của một BĐS.
- `Favorite.PropertyId`: Unique (Single-user không đánh dấu yêu thích trùng 1 BĐS).
- `ShortlistItem(ShortlistId, PropertyId)`: Unique (1 BĐS không xuất hiện 2 lần trong cùng 1 Shortlist).
- `Customer.Phone`: Khuyến nghị kiểm tra trùng (Soft warning theo `UF-10`, cho phép người dùng quyết định nếu có khách dùng chung số gia đình).

### 4. Quy tắc xóa dữ liệu (Delete Rules)
- **Soft Delete (`DeletedAt`):** Áp dụng cho `Property`, `Customer`, `PropertySource`, `Shortlist`. Không xóa cứng để bảo toàn lịch sử `PropertyRecommendation`, `CustomerInteraction`, `PropertyHistory` và `SourceRecord`.
- **Append-Only (Không xóa):** `PropertyHistory`, `CrawlJob`, `CrawlResult`, `SourceChangeLog`, `BackupRecord` chỉ ghi thêm để đảm bảo kiểm toán (audit trail).
- **Cascade Delete (Chỉ áp dụng cho bảng phụ thuộc trực tiếp khi xóa cứng trong trường hợp dọn dẹp):** `ShortlistItem` khi xóa `Shortlist`; `Favorite` khi bỏ yêu thích.

### 5. Quy tắc phân biệt Dữ liệu gốc và Dữ liệu chuẩn hóa
- **Dữ liệu gốc (`SourceRecord.RawPayload`):** Lưu nguyên bản dữ liệu thu thập từ Excel/CSV hoặc Website Crawler, **không chỉnh sửa** sau khi thu thập để phục vụ đối chiếu và phát hiện thay đổi.
- **Dữ liệu chuẩn hóa (`SourceRecord.NormalizedPayload` & `Property`):** Đã quy đổi đơn vị VND, m², chuẩn hóa địa chỉ và loại hình để phục vụ tìm kiếm, lọc, so sánh và Property Matching.

---

## E. DATA LIFECYCLE (Vòng đời dữ liệu)

1. **Vòng đời `SourceRecord` (`DuplicateStatus`):**
   Thu thập (`RawPayload`) → Chuẩn hóa (`NormalizedPayload`) → Đánh giá `DuplicateConfidence` (`HIGH`/`MEDIUM`/`LOW`) → `NEW` (tạo BĐS mới) / `PENDING_REVIEW` (chờ duyệt) / `AUTO_MERGED` / `MANUAL_MERGED` / `UNMERGED` (sau Undo Merge) / `REJECTED`.
2. **Vòng đời `Property` (2 chiều độc lập):**
   - *`AvailabilityStatus`:* `NEWLY_COLLECTED` → `FOR_SALE` / `FOR_RENT` ↔ `ON_HOLD` → `TRANSACTED` / `UNAVAILABLE` → Soft Delete (`DeletedAt`).
   - *`VerificationStatus`:* `UNVERIFIED` → `IN_PROGRESS` → `VERIFIED` ↔ `NEEDS_REVERIFICATION`.
3. **Vòng đời `Customer`:**
   `New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won` / `Lost` → `ARCHIVED / SOFT_DELETED`.
4. **Vòng đời `BackupRecord`:**
   `IN_PROGRESS` → `COMPLETED` (Sẵn sàng Restore) hoặc `FAILED` (Ghi log lỗi) → `PRUNED` (Dọn dẹp bản cũ theo chính sách lưu giữ cục bộ).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.1 | 2026-12-17 | Xóa `PropertyStatus` khỏi bảng thực thể (chuyển thành 2 Enum độc lập của `Property`); chuẩn hóa `RawPayload`/`NormalizedPayload`/`DuplicateConfidence`/`DuplicateStatus`; bổ sung đầy đủ khóa ngoại (`PropertyTypeConfig`, `PropertyMedia`, `ViewingAppointment`, `Task`, `Reminder`); làm rõ `Attachment` là Future Scope sau khi `OQ-02` đã `RESOLVED`. |
| v1.0 | 2026-12-17 | Thiết kế Domain Model đầy đủ cho 5 miền dữ liệu MVP, quy tắc toàn vẹn và vòng đời dữ liệu. |

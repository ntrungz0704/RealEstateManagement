# DOMAIN MODEL — Mô hình miền dữ liệu, Toàn vẹn & Vòng đời dữ liệu

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chưa chọn công nghệ database cụ thể; đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0, [BUSINESS_RULES.md](file:///e:/RealEstateManagement/02_Product_Requirements/BUSINESS_RULES.md) v1.0 và [USER_FLOWS.md](file:///e:/RealEstateManagement/04_User_Flows/USER_FLOWS.md) v1.0)

---

## A. DOMAIN MODEL — Các thực thể & Trách nhiệm

### 1. Property Domain (Miền Bất động sản)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **Property** | `MVP` | Thực thể trung tâm đại diện cho một BĐS duy nhất sau khi đã chuẩn hóa và xử lý trùng lặp. Lưu trường cố định (giá VND, diện tích, loại hình, tiêu đề, ghi chú), trạng thái hiện tại, trạng thái xác minh tổng thể, `CreatedAt`, `UpdatedAt`, `DeletedAt` (Soft Delete). |
| **PropertyLocation** | `MVP` | Lưu thông tin địa lý chuẩn hóa của BĐS (tỉnh/thành, quận/huyện, phường/xã, đường, địa chỉ hiển thị, tọa độ nếu có). Quan hệ `1:1` với `Property`. |
| **PropertyFeature** | `MVP` | Lưu các thuộc tính mở rộng / **Custom Fields** (cặp key–value có định nghĩa kiểu dữ liệu) giúp linh hoạt mở rộng trường thông tin mà không cần sửa schema lõi. Quan hệ `1:N` với `Property`. |
| **PropertyMedia** | `MVP (Cơ bản — OQ-02) / Future (Media Library)` | Lưu đường dẫn ảnh/video gắn với BĐS (ảnh đại diện, thứ tự hiển thị). Trong MVP chỉ phục vụ đính kèm cơ bản nếu Project Owner xác nhận `OQ-02`. |
| **PropertyVerification** | `MVP` | Lưu kết quả **xác minh theo từng nhóm thông tin** (ví dụ: Giá, Pháp lý, Hiện trạng, Thông tin nguồn), trạng thái xác minh từng nhóm, ghi chú và thời điểm xác minh. Quan hệ `1:N` với `Property`. |
| **PropertyHistory** | `MVP` | Lưu vết **lịch sử thay đổi quan trọng** của BĐS (giá cũ → giá mới, trạng thái cũ → mới, thay đổi xác minh, sự kiện gộp trùng). Dữ liệu chỉ ghi thêm (append-only). |
| **PropertyStatus** | `MVP` | Danh mục/Enum chuẩn hóa các trạng thái vòng đời BĐS (ví dụ: `DRAFT`, `AVAILABLE`, `ON_HOLD`, `SOLD_RENTED`, `UNAVAILABLE` — chi tiết chờ chốt tại `OQ-09`). |

### 2. Source Domain (Miền Nguồn hàng & Thu thập)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **PropertySource** | `MVP` | Đại diện cho **Source Profile** (cá nhân, môi giới, website công khai, file Excel/CSV, Public API). Lưu thông tin nguồn, mức độ tin cậy (`TrustScore` / `TrustLevel`), trạng thái hoạt động. |
| **SourceRecord** | `MVP` | Đại diện cho **một bản ghi dữ liệu gốc** thu thập từ một nguồn cụ thể (1 dòng Excel, 1 URL crawl, hoặc 1 lần nhập tay). **Phân biệt rõ với `Property`:** lưu riêng `RawData` (dữ liệu gốc chưa sửa) và `NormalizedData` (dữ liệu đã chuẩn hóa), trạng thái duyệt trùng (`PENDING_REVIEW`, `MERGED`, `CREATED_NEW`, `REJECTED`). Một `Property` có thể liên kết `1:N` với nhiều `SourceRecord`. |
| **CrawlJob** | `MVP` | Đại diện cho một phiên chạy thu thập dữ liệu (Import Excel/CSV, Crawl URL thủ công, Crawl theo bộ lọc, hoặc Quét định kỳ). Lưu thời gian bắt đầu/kết thúc, trạng thái, tổng số bản ghi xử lý/thành công/lỗi. |
| **CrawlResult** | `MVP` | Chi tiết kết quả từng mục trong `CrawlJob` (URL/dòng số mấy, trạng thái thành công/lỗi, mã lỗi/lý do, liên kết tới `SourceRecord` tạo ra). |
| **SourceChangeLog** | `MVP` | Ghi nhận biến động phát hiện bởi crawler định kỳ trên một `SourceRecord` (ví dụ: đổi giá trên web gốc, URL trả về 404). Chỉ dùng để sinh **cảnh báo (`Notification`)**, không tự động đổi `PropertyStatus`. |

### 3. Customer Domain (Miền Khách hàng & CRM)

| Thực thể | Phạm vi | Trách nhiệm chính |
|---|---|---|
| **Customer** | `MVP` | Hồ sơ khách hàng (họ tên, số điện thoại, email, nguồn khách, trạng thái Customer Pipeline, ghi chú). Hỗ trợ Soft Delete. |
| **CustomerRequirement** | `MVP` | Lưu tiêu chí nhu cầu BĐS của khách hàng (loại giao dịch, loại hình BĐS, khu vực, khoảng ngân sách VND, khoảng diện tích, yêu cầu khác). Một khách có thể có `1:N` nhu cầu (ví dụ nhu cầu hiện tại và nhu cầu cũ hoặc nhiều nhu cầu song song). |
| **CustomerInteraction** | `MVP` | Lưu lịch sử liên hệ và tương tác (`Interaction History`: kênh liên hệ, thời điểm, nội dung tóm tắt, kết quả). Quan hệ `1:N` với `Customer`. |
| **CustomerProperty** | `MVP` | Bảng liên kết **N–N** thể hiện mối quan tâm giữa Khách hàng và BĐS (mức độ quan tâm, trạng thái hiện tại, ghi chú riêng). |
| **PropertyRecommendation** | `MVP` | Lưu lịch sử **giới thiệu BĐS cho khách hàng** (ngày giới thiệu, trạng thái phản hồi, lý do từ chối/quan tâm, liên kết tới `Customer` và `Property`). Hỗ trợ quan hệ N–N (1 BĐS giới thiệu cho nhiều khách; 1 khách nhận nhiều BĐS). |
| **ViewingAppointment** | `MVP (Chờ xác nhận OQ-01)` | Lưu lịch hẹn xem nhà gắn với `Customer` và `Property` (thời gian hẹn, địa điểm, trạng thái hoàn thành/hủy, ghi chú sau khi xem). |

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
| **Reminder** | `MVP` | Nhắc việc theo thời hạn (tiêu đề, hạn xử lý `DueAt`, trạng thái hoàn thành, tham chiếu tùy chọn tới `Customer` hoặc `Property`). |
| **SystemSetting** | `MVP` | Cấu hình cục bộ của hệ thống (ngôn ngữ mặc định, lịch backup tự động, thư mục backup, định nghĩa Custom Fields). |
| **BackupRecord** | `MVP` | Lưu lịch sử các bản sao lưu tự động và thủ công (thời điểm, loại backup, đường dẫn file, dung lượng, trạng thái, checksum kiểm tra toàn vẹn). |
| **Attachment** | `Future (Chờ xác nhận OQ-02)` | Tệp đính kèm chung (hồ sơ pháp lý, PDF, ảnh) có thể gắn vào BĐS hoặc Khách hàng. |

### 6. Future Scope Entities (Không triển khai trong MVP) `[Confirmed — Future]`
- **Marketing Domain `[Future]`:** `MarketingPost`, `MarketingTemplate`, `MarketingMetricLog`, `MediaAsset`.
- **Transaction Domain `[Future]`:** `Transaction`, `TransactionPayment`, `TransactionExpense`, `Commission`.
- **Document Domain `[Future]`:** `Document`, `DocumentVersion`, `DocumentReference`.

---

## D. DATA INTEGRITY RULES (Quy tắc toàn vẹn dữ liệu)

### 1. Khóa chính (Primary Keys)
- Tất cả thực thể sử dụng khóa chính định danh duy nhất `Id` (kiểu `UUID` hoặc định danh độc lập không phụ thuộc thứ tự để thuận tiện cho Backup/Restore và đồng bộ cục bộ).

### 2. Khóa ngoại & Quan hệ tham chiếu (Foreign Keys)
- `PropertyLocation.PropertyId` → `Property.Id` (`1:1`).
- `PropertyFeature.PropertyId` → `Property.Id` (`N:1`).
- `PropertyVerification.PropertyId` → `Property.Id` (`N:1`).
- `PropertyHistory.PropertyId` → `Property.Id` (`N:1`).
- `SourceRecord.SourceId` → `PropertySource.Id` (`N:1`).
- `SourceRecord.PropertyId` → `Property.Id` (`N:1`, nullable khi đang chờ duyệt trùng hoặc bị từ chối).
- `CrawlResult.CrawlJobId` → `CrawlJob.Id` (`N:1`).
- `SourceChangeLog.SourceRecordId` → `SourceRecord.Id` (`N:1`).
- `CustomerRequirement.CustomerId` → `Customer.Id` (`N:1`).
- `CustomerInteraction.CustomerId` → `Customer.Id` (`N:1`).
- `PropertyRecommendation.CustomerId` → `Customer.Id`, `PropertyRecommendation.PropertyId` → `Property.Id`.
- `ShortlistItem.ShortlistId` → `Shortlist.Id`, `ShortlistItem.PropertyId` → `Property.Id`.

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

1. **Vòng đời `SourceRecord`:**
   `COLLECTED` (Thu thập thô) → `NORMALIZED` (Chuẩn hóa) → `PENDING_REVIEW` (Nghi ngờ trùng) / `AUTO_MERGED` (Gộp tự động) / `LINKED_NEW` (Tạo BĐS mới) / `REJECTED` (Bỏ qua).
2. **Vòng đời `Property`:**
   `CREATED` (Từ nhập tay hoặc `SourceRecord`) → `VERIFIED` (Xác minh từng nhóm & tổng thể) → `ACTIVE / AVAILABLE` (Sẵn sàng tìm kiếm & Matching) → `UPDATED` (Ghi `PropertyHistory` khi đổi giá/trạng thái) → `UNAVAILABLE / SOLD_RENTED` (Ngưng Matching mới, giữ lịch sử) → `ARCHIVED / SOFT_DELETED`.
3. **Vòng đời `Customer`:**
   `New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won` / `Lost` → `ARCHIVED / SOFT_DELETED`.
4. **Vòng đời `BackupRecord`:**
   `IN_PROGRESS` → `COMPLETED` (Sẵn sàng Restore) hoặc `FAILED` (Ghi log lỗi) → `PRUNED` (Dọn dẹp bản cũ theo chính sách lưu giữ cục bộ).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Thiết kế Domain Model đầy đủ cho 5 miền dữ liệu MVP, quy tắc toàn vẹn và vòng đời dữ liệu. |

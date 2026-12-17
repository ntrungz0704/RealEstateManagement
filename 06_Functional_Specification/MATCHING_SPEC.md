# PROPERTY MATCHING SPECIFICATION — Đặc tả thuật toán & Logic ghép nối BĐS

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Trọng số và ngưỡng lọc dưới đây là đề xuất minh bạch để Project Owner rà soát; đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0 và [DATA_DICTIONARY.md](file:///e:/RealEstateManagement/05_Data_Architecture/DATA_DICTIONARY.md) v1.0)

---

## 1. Identification
- **Feature ID:** `FEAT-MATCH-01`
- **Feature Name:** Tự động ghép nối BĐS phù hợp với nhu cầu khách hàng (Property Matching)
- **Module:** Property Matching (`CRM-002` — Tab *BĐS phù hợp*)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

## 2. Description
- **Business Purpose:** Tự động sàng lọc kho BĐS để đề xuất các lựa chọn phù hợp nhất với từng nhu cầu khách hàng, giảm thời gian rà soát thủ công.
- **User Goal:** Xem ngay danh sách BĐS khớp nhất với nhu cầu của khách kèm **giải thích rõ lý do khớp và điểm chưa khớp**.
- **Expected Outcome:** Danh sách BĐS được xếp hạng minh bạch, có thể chuyển thẳng sang Shortlist hoặc Giới thiệu cho khách.

## 3. Inputs
- **Required Fields:** `CustomerRequirement` đang `IsActive = true` của khách hàng; tập `Property` trong hệ thống.
- **Optional Fields:** Tùy chọn lọc bổ sung tại màn hình Matching (ví dụ: *Chỉ hiện BĐS đã xác minh*, *Ẩn BĐS đã giới thiệu cho khách này*).

---

## 4. Processing — Cơ chế lọc, chấm điểm & giải thích `[Proposed]`

### 4.1. Hard Filters (Bộ lọc cứng — Loại trừ trực tiếp)
Một BĐS **bắt buộc** thỏa mãn toàn bộ điều kiện sau mới được đưa vào danh sách chấm điểm:
1. **Không bị xóa mềm:** `Property.DeletedAt IS NULL`.
2. **Đang khả dụng:** `Property.Status == AVAILABLE` *(loại trừ BĐS đã bán/thuê hoặc không khả dụng theo `EC-07`)*.
3. **Đúng loại giao dịch:** `Property.TransactionType == CustomerRequirement.TransactionType` (`SALE` hoặc `RENT`).

### 4.2. Soft Preferences & Scoring Criteria (Tiêu chí chấm điểm mềm)
Các tiêu chí sau được dùng để tính điểm phù hợp trên thang **100 điểm**, cho phép BĐS gần khớp vẫn được hiển thị kèm cảnh báo chênh lệch:

| Tiêu chí | Trọng số đề xuất (`[Proposed]`) | Quy tắc tính điểm thành phần |
|---|---|---|
| **1. Ngân sách (Price)** | **35 điểm** | • Nằm trong `[MinPriceVnd, MaxPriceVnd]`: **100%** (35đ).<br>• Chênh lệch ngoài khoảng `<= 10%`: **60%** (21đ).<br>• Chênh lệch ngoài khoảng `> 10%` đến `<= 20%`: **25%** (8.75đ).<br>• Chênh lệch `> 20%`: **0%**. |
| **2. Khu vực (Location)** | **30 điểm** | • Khớp đúng Quận/Huyện (hoặc Phường/Xã) trong `TargetAreas`: **100%** (30đ).<br>• Cùng Tỉnh/Thành nhưng khác Quận/Huyện: **20%** (6đ).<br>• Khác Tỉnh/Thành: **0%**. |
| **3. Loại hình BĐS (Property Type)** | **20 điểm** | • Thuộc danh sách `PropertyTypes` khách muốn: **100%** (20đ).<br>• Không thuộc: **0%**. |
| **4. Diện tích (Area)** | **15 điểm** | • Nằm trong `[MinAreaSqm, MaxAreaSqm]`: **100%** (15đ).<br>• Chênh lệch ngoài khoảng `<= 15%`: **50%** (7.5đ).<br>• Chênh lệch `> 15%`: **0%**. |

> **Điểm ưu tiên phụ (Tie-breaker):** Khi 2 BĐS có cùng tổng điểm, ưu tiên BĐS có `OverallVerificationStatus = VERIFIED` trước, sau đó đến BĐS mới cập nhật gần nhất (`UpdatedAt` giảm dần).

### 4.3. Xử lý Dữ liệu thiếu (Missing Data Handling)
- **Khi Khách hàng không nhập một tiêu chí** (ví dụ: không giới hạn diện tích): Tiêu chí đó được loại khỏi mẫu số và trọng số của các tiêu chí còn lại được **chuẩn hóa tỷ lệ (re-normalize)** về tổng 100 điểm.
- **Khi BĐS thiếu dữ liệu ở một tiêu chí khách hàng có yêu cầu** (ví dụ: `PriceVnd = null` — giá thỏa thuận): Tiêu chí đó nhận **0 điểm** (hoặc điểm trung lập nếu cấu hình sau) và **bắt buộc gắn nhãn cảnh báo** *"Thiếu thông tin giá"* trong phần Match Explanation để người dùng biết không phải do sai lệch mà do thiếu dữ liệu.

### 4.4. Xử lý Tiêu chí mâu thuẫn (Conflicting Criteria)
- Trường hợp nhu cầu khách hàng có ràng buộc bất hợp lý (ví dụ: `MinPriceVnd > MaxPriceVnd`): Chặn ngay từ bước nhập liệu (`FEAT-CRM-02`).
- Trường hợp khách hàng có yêu cầu rất khắt khe dẫn đến 0 BĐS đạt điểm cao (`>= 70`): Hệ thống vẫn hiển thị nhóm **Gần khớp** (điểm `40–69`) tách biệt rõ với nhóm **Phù hợp cao** (`>= 70`), đồng thời chỉ rõ tiêu chí nào đang gây lệch nhiều nhất (`EC-09`).

### 4.5. Match Explanation (Bắt buộc giải thích cơ sở tính toán)
Hệ thống **không bao giờ** chỉ hiển thị một con số phần trăm đơn lẻ. Mỗi BĐS trong kết quả Matching bắt buộc hiển thị **bảng/thẻ giải thích ngắn gọn** gồm:
- **Điểm tổng & Phân loại:** Ví dụ `85/100 — Phù hợp cao`.
- **Chi tiết từng tiêu chí:**
  - `✅ Khu vực`: Khớp Quận 7 (+30/30đ).
  - `✅ Loại hình`: Khớp Nhà phố (+20/20đ).
  - `✅ Diện tích`: 80 m² nằm trong khoảng 70–100 m² (+15/15đ).
  - `⚠️ Giá`: 8.4 tỷ — cao hơn ngân sách tối đa 8 tỷ khoảng 5% (+21/35đ).
- **Trạng thái liên quan:** Gắn nhãn nếu BĐS này **đã từng được giới thiệu** cho khách hàng trước đó.

---

## 5. Outputs
- **Results:** Danh sách BĐS gợi ý sắp xếp theo điểm giảm dần, kèm Match Explanation chi tiết.
- **Status / Empty State:** Nếu không có BĐS nào đạt ngưỡng tối thiểu (`< 40đ`) → Hiển thị trạng thái trống kèm nút mở tìm kiếm nâng cao `PROP-001`.

## 6. User Interactions
- **Available Actions:** Bật/tắt bộ lọc *"Chỉ hiện BĐS đã xác minh"*, *"Ẩn BĐS đã giới thiệu"*, Mở chi tiết `PROP-002`, Thêm vào Shortlist (`SHRT-003`), Chọn nhiều BĐS để So sánh (`SHRT-002`), Giới thiệu trực tiếp cho khách (`REC-001`).

## 7. Business Rules
- Tuân thủ `BR-CRM-05`, `EC-07`, `EC-08`, `EC-09`.

## 8. Acceptance Criteria
- **Given** Khách hàng A có nhu cầu mua Nhà phố Quận 7, giá 6–8 tỷ, diện tích 60–90 m², **When** người dùng mở tab *BĐS phù hợp* trên `CRM-002`, **Then** hệ thống loại bỏ các BĐS cho thuê hoặc đã bán, xếp hạng các BĐS khả dụng theo điểm và hiển thị rõ chi tiết từng tiêu chí khớp/chưa khớp bên cạnh điểm số.
- **Given** BĐS B có giá `null` (thỏa thuận), **When** xuất hiện trong kết quả Matching, **Then** phần Match Explanation hiển thị rõ nhãn *"Thiếu thông tin giá"* thay vì chỉ trừ điểm âm thầm.

---

## 9. Open Questions về thuật toán Matching `[Open Question]`
1. **OQ-MATCH-01:** Trọng số đề xuất (`Giá 35%`, `Khu vực 30%`, `Loại hình 20%`, `Diện tích 15%`) đã phù hợp với thực tế tư vấn của Project Owner chưa, hay cần điều chỉnh (hoặc cho phép tùy chỉnh trong Settings ở giai đoạn sau)?
2. **OQ-MATCH-02:** Ngưỡng chênh lệch giá chấp nhận được cho nhóm "Gần khớp" là `10%–20%` đã hợp lý chưa?

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Đặc tả chi tiết Property Matching gồm Hard Filters, Soft Preferences, Trọng số đề xuất, xử lý Missing Data và Match Explanation. |

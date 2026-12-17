# PROPERTY MATCHING SPECIFICATION — Lọc theo điều kiện & Biên độ ngân sách (MVP)

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (`OQ-MATCH-01` và `OQ-MATCH-02` đã `RESOLVED` — **NO SCORING IN MVP**, loại bỏ hoàn toàn điểm %, trọng số 35/30/20/15 và ngưỡng điểm 70/40)

---

## 1. Identification
- **Feature ID:** `FEAT-MATCH-01`
- **Feature Name:** Ghép nối BĐS theo điều kiện (Condition-based Property Matching)
- **Module:** Property Matching (`CRM-002` — Tab *BĐS phù hợp*)
- **Priority:** Must Have
- **Scope:** MVP `[Confirmed]`

## 2. Description
- **Business Purpose:** Tự động sàng lọc kho BĐS khả dụng dựa trên các điều kiện nhu cầu của khách hàng (`CustomerRequirement`), tách bạch kết quả khớp hoàn toàn trong ngân sách (**Normal Match**) và kết quả vượt ngân sách trong biên độ cho phép (**Near Match**).
- **User Goal:** Xem ngay danh sách BĐS phù hợp kèm giá thực tế, mức chênh lệch ngân sách và lý do khớp minh bạch mà không bị nhiễu bởi điểm phần trăm mơ hồ.
- **Expected Outcome:** Danh sách **Normal Match** và **Near Match** rõ ràng, tôn trọng ngữ cảnh `SALE`/`RENT`, chuyển thẳng sang Shortlist hoặc Giới thiệu cho khách.

## 3. Inputs
- **Required Fields:** `CustomerRequirement` đang `IsActive = true` (`TransactionType`, `PropertyTypes[]`, `TargetAreas[]`, `MinPriceVnd`, `MaxPriceVnd`, `MinAreaSqm`, `MaxAreaSqm`, `Bedrooms`...).
- **Optional Fields:** Tùy chọn lọc nhanh trên màn hình Matching: *Chỉ hiện BĐS Đã xác minh*, *Ẩn BĐS đã giới thiệu cho khách này*, *Hiện/Ẩn nhóm Near Match*.

---

## 4. Processing — Cơ chế lọc theo điều kiện & Biên độ vượt ngân sách `[Confirmed]`

### 4.1. Nguyên tắc cốt lõi (NO SCORING IN MVP)
- **Không** tính điểm phần trăm (%), **không** xếp hạng theo trọng số, **không** dùng ngưỡng điểm (như 70 hoặc 40).
- Mọi kết quả đều được xác định bằng **điều kiện lọc minh bạch (condition-based filtering)**.

### 4.2. Hard Filters (Điều kiện bắt buộc)
Một BĐS chỉ được xem xét khi thỏa mãn đồng thời:
1. **Không bị xóa mềm:** `Property.DeletedAt IS NULL`.
2. **Đang khả dụng theo đúng loại giao dịch (`OQ-05`, `OQ-09`):**
   - Nếu `CustomerRequirement.TransactionType == SALE` → `Property.TransactionType == SALE` và `Property.AvailabilityStatus == Đang bán`.
   - Nếu `CustomerRequirement.TransactionType == RENT` → `Property.TransactionType == RENT` và `Property.AvailabilityStatus == Đang cho thuê`.
   - *(Lưu ý: `VerificationStatus` độc lập với `AvailabilityStatus`; BĐS chưa xác minh vẫn có thể xuất hiện kèm badge trạng thái xác minh trừ khi người dùng bật bộ lọc "Chỉ hiện Đã xác minh").*
3. **Khớp các điều kiện cơ bản đã nhập** (nếu khách có nhập): Loại hình BĐS (`PropertyTypes`), Khu vực (`TargetAreas`), Diện tích (`MinAreaSqm`–`MaxAreaSqm`), Số phòng ngủ (nếu có).

### 4.3. Over-Budget Tolerance (Quy tắc biên độ vượt ngân sách — `OQ-MATCH-02`)
Áp dụng đúng ngữ cảnh giá **Bán (`SALE`)** hoặc **Thuê (`RENT`)** so với `CustomerRequirement.MaxPriceVnd`:

| Nhóm kết quả | Điều kiện giá | Hành vi hiển thị |
|---|---|---|
| **Normal Match** | `MinPriceVnd <= PriceVnd <= MaxPriceVnd` | Hiển thị ở nhóm chính **Phù hợp trong ngân sách**. |
| **Near Match (Mức 1)** | Vượt `MaxPriceVnd` tối đa **đến 10%** (`MaxPriceVnd < PriceVnd <= MaxPriceVnd * 1.10`) | Hiển thị ở nhóm **Gần khớp (Vượt ngân sách <= 10%)** kèm giá thực tế và số tiền/% vượt cụ thể. |
| **Near Match (Mức 2)** | Vượt `MaxPriceVnd` **trên 10% đến 20%** (`MaxPriceVnd * 1.10 < PriceVnd <= MaxPriceVnd * 1.20`) | Hiển thị ở nhóm **Gần khớp (Vượt ngân sách 10%–20%)** kèm giá thực tế và số tiền/% vượt cụ thể. |
| **Loại trừ mặc định** | Vượt `MaxPriceVnd` **trên 20%** (`PriceVnd > MaxPriceVnd * 1.20`) | **Loại khỏi** kết quả Near Match mặc định. |

> **Thứ tự sắp xếp mặc định (không dùng điểm số):** Sắp xếp theo nhóm (`Normal Match` → `Near Match <= 10%` → `Near Match 10%–20%`), trong cùng nhóm ưu tiên BĐS `Đã xác minh` trước, sau đó theo `UpdatedAt` mới nhất.

### 4.4. Xử lý Dữ liệu thiếu (Missing Data Handling)
- Nếu Khách hàng **không nhập** một điều kiện (ví dụ bỏ trống `MinAreaSqm`/`MaxAreaSqm`) → Điều kiện đó không bị áp dụng để loại BĐS.
- Nếu BĐS **thiếu thông tin giá** (`PriceVnd = null` — giá thỏa thuận) → Không tự động xếp vào Normal Match; có thể hiển thị ở mục tham khảo kèm nhãn rõ ràng *"Chưa có giá (Thỏa thuận)"*.

### 4.5. Match Explanation (Giải thích điều kiện khớp minh bạch)
Mỗi BĐS trong kết quả Matching hiển thị rõ:
- **Nhãn nhóm:** `Phù hợp trong ngân sách` hoặc `Gần khớp — Vượt ngân sách +5% (+400 triệu ₫)`.
- **Danh sách điều kiện khớp:** Ví dụ `✅ Giao dịch: Bán`, `✅ Loại hình: Nhà phố`, `✅ Khu vực: Quận 7`, `✅ Diện tích: 80 m² (trong 60–90 m²)`, `⚠️ Giá: 8.4 tỷ (vượt tối đa 8 tỷ là 400 triệu ₫ / +5%)`.
- **Trạng thái liên quan:** Badge `VerificationStatus` và nhãn nếu BĐS đã từng được giới thiệu cho khách.

---

## 5. Outputs & User Interactions
- **Outputs:** Danh sách phân tách rõ **Normal Match** và **Near Match**; nếu trống cả hai nhóm → hiển thị Empty State kèm nút mở `PROP-001`.
- **User Interactions:** Bật/tắt lọc *Chỉ hiện Đã xác minh*, *Ẩn đã giới thiệu*, *Thêm Shortlist*, *So sánh*, *Giới thiệu cho khách (`REC-001`)*.

## 6. Acceptance Criteria (Given / When / Then)
- **Given** Khách hàng A cần mua (`SALE`) Nhà phố Quận 7, ngân sách 6–8 tỷ, **When** mở tab *BĐS phù hợp* trên `CRM-002`, **Then** BĐS giá 7.8 tỷ hiển thị ở nhóm **Normal Match**, BĐS giá 8.4 tỷ (+5%) và 9.2 tỷ (+15%) hiển thị ở nhóm **Near Match** kèm mức chênh lệch rõ ràng, còn BĐS giá 10 tỷ (+25%) bị loại khỏi kết quả mặc định; không có điểm % nào xuất hiện.
- **Given** BĐS đang có `AvailabilityStatus = Đang bán` và `VerificationStatus = Chưa xác minh`, **When** chạy Matching, **Then** BĐS vẫn xuất hiện (kèm badge *Chưa xác minh*) nếu người dùng không bật bộ lọc *Chỉ hiện Đã xác minh*.

---

## 7. Trạng thái Open Questions `[RESOLVED]`
- **`OQ-MATCH-01`:** `RESOLVED` — Không chấm điểm trong MVP (NO SCORING), dùng lọc theo điều kiện.
- **`OQ-MATCH-02`:** `RESOLVED` — Áp dụng biên độ vượt ngân sách `<= 10%` và `> 10%–20%` là Near Match; `> 20%` loại khỏi Near Match mặc định.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.0 | 2026-12-17 | Loại bỏ hoàn toàn cơ chế chấm điểm %, trọng số 35/30/20/15 và ngưỡng 70/40; chuyển sang lọc theo điều kiện + biên độ vượt ngân sách 10–20% (`OQ-MATCH-01/02`). |
| v1.0 | 2026-12-17 | Bản đề xuất ban đầu có trọng số chấm điểm (đã thay thế). |

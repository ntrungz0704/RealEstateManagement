# WP-11A — PROJECT OWNER DECISIONS REQUIRED

> **Trạng thái:** `APPROVED BY PROJECT OWNER` (Đã phê duyệt toàn bộ `OD-11A-01`..`OD-11A-06` chọn **Option A** cùng 4 quyết định bổ sung `SD-11A-01`..`SD-11A-04`).

---

## OD-11A-01 — Thời điểm khởi tạo Deal (Deal Entry Point)
- **Context:** Hệ thống đã có `Customer.pipelineStage` (7 bước) và sẽ có `PropertyViewing`.
- **Problem:** Nên mở `Deal` từ giai đoạn `NEGOTIATING` (khi khách chọn căn cụ thể để đàm phán) hay mở ngay từ `LEAD`?
- **Options:**
  - **Option A (Khuyến nghị):** Mở Deal từ `NEGOTIATING` trở đi (`NEGOTIATING → DEPOSIT → CONTRACTED → COMPLETED | CANCELLED | LOST`).
  - **Option B:** Mở Deal ngay từ `LEAD` (10 trạng thái).
- **Pros/Cons:** Option A tránh trùng lặp với `Customer.pipelineStage` và không sinh hàng trăm Deal rác; Option B gom mọi thứ vào Deal nhưng gây nhập liệu kép.
- **Recommendation:** **Option A.**

## OD-11A-02 — Quan hệ Khách hàng trong một Deal (Single vs Multi-Customer Deal)
- **Context:** Đa số giao dịch cá nhân có 1 khách chính (người mua/thuê); đôi khi có đồng mua (vợ chồng/đối tác).
- **Problem:** Có cần bảng trung gian `deal_customers` (N:M) ngay trong MVP không?
- **Options:**
  - **Option A (Khuyến nghị):** `deals.primary_customer_id` (1 khách chính) + trường `co_buyer_notes` trong MVP; mở rộng N:M sau nếu cần.
  - **Option B:** Bảng N:M `deal_customers` ngay trong MVP.
- **Recommendation:** **Option A** (giảm độ phức tạp UI & query cho single-user MVP).

## OD-11A-03 — Chia hoa hồng (Commission Split) & Thu nhiều đợt (Installments)
- **Context:** Thực tế môi giới Việt Nam rất phổ biến việc chia hoa hồng (đầu chủ / đầu khách / cộng tác viên) và nhận hoa hồng làm 2–3 đợt (cọc + công chứng + sang tên).
- **Options:**
  - **Option A (Khuyến nghị):** Hỗ trợ cả `split_out_vnd` (số tiền chia ra ngoài) và bảng `commission_receipts` (nhận nhiều đợt) ngay trong WP-11C.
  - **Option B:** Chỉ lưu 1 tổng hoa hồng và 1 ngày nhận tiền duy nhất.
- **Recommendation:** **Option A** (bắt buộc để phản ánh đúng tiền thực nhận của môi giới cá nhân).

## OD-11A-04 — Quản lý tiền đặt cọc trong MVP
- **Context:** Trong giao dịch BĐS, tiền đặt cọc là tiền giữa bên mua và bên bán, **không phải** dòng tiền thu nhập của môi giới.
- **Options:**
  - **Option A (Khuyến nghị):** Lưu `deposit_amount_vnd` và `deposit_date` như thông tin tham chiếu trên `deals`, **không** hạch toán vào `financial_transactions` (tránh làm sai lệch Net Cashflow của môi giới).
  - **Option B:** Đưa tiền đặt cọc vào sổ thu chi.
- **Recommendation:** **Option A.**

## OD-11A-05 — Gắn chi phí theo từng Deal (Deal-level Expense Attribution)
- **Context:** Môi giới có chi phí chung (điện thoại, xăng xe tháng) và chi phí trực tiếp cho 1 căn/1 thương vụ (chạy ads riêng, trích lục, tiếp khách chốt cọc).
- **Options:**
  - **Option A (Khuyến nghị):** Cho phép `deal_id` và `property_id` là **tùy chọn (nullable)** trên `financial_transactions` để hỗ trợ cả chi phí chung lẫn tính lợi nhuận ròng theo Deal.
  - **Option B:** Không gắn chi phí với Deal.
- **Recommendation:** **Option A.**

## OD-11A-06 — Công nợ ngoài hoa hồng (Non-Commission Receivables/Payables)
- **Context:** Đôi khi môi giới ứng tiền hộ khách (phí công chứng, đo đạc) hoặc nợ phí quảng cáo.
- **Options:**
  - **Option A (Khuyến nghị):** Ngoài phạm vi MVP; MVP chỉ theo dõi công nợ **Hoa hồng phải thu (Receivable Commission)**, các khoản khác ghi chú bằng text.
  - **Option B:** Xây module công nợ phải thu/phải trả tổng quát ngay trong MVP.
- **Recommendation:** **Option A** (giữ hệ thống gọn, không biến thành phần mềm kế toán).
- **Decision Status:** `APPROVED — OPTION A`

---

## Quyết định bổ sung đã phê duyệt (Supplementary Decisions)

- **SD-11A-01 (`property_viewings.deal_id`):** Cho phép `deal_id` nullable trên `property_viewings` để liên kết lượt xem với Deal khi phù hợp; **không bắt buộc** mọi lượt xem phải thuộc một Deal. (`APPROVED`)
- **SD-11A-02 (Deal Status Enum):** Enum trạng thái của `deals` bắt đầu chính thức từ `NEGOTIATING`: `NEGOTIATING → DEPOSIT → CONTRACTED → COMPLETED | CANCELLED | LOST` (loại bỏ `QUALIFIED` để tránh mơ hồ). (`APPROVED`)
- **SD-11A-03 (Commission Participants):** Chưa triển khai bảng `commission_participants` trong MVP; sử dụng `split_out_vnd` + `notes` trên `commission_agreements`. (`APPROVED`)
- **SD-11A-04 (Undefined KPIs Guardrail):** Các KPI chưa đủ định nghĩa chính thức (như `Earned Commission KPI`, `Deal Conversion`, `Viewing Conversion`, `Pipeline Value`) **tuyệt đối không được tự ý triển khai bằng công thức giả định** cho đến khi được đặc tả và phê duyệt riêng. (`APPROVED`)

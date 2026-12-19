# 04 — DEAL LIFECYCLE SPECIFICATION

## 1. Trạng thái chính thức (`OD-11A-01`, `SD-11A-02`, `OD-11B-03`, `OD-11B-05`)
Deal bắt đầu từ `NEGOTIATING` (không có `LEAD` hay `QUALIFIED`).
- **Tập trạng thái `ACTIVE` (Đang hoạt động — `OD-11B-05`):** `{ 'NEGOTIATING', 'DEPOSIT', 'CONTRACTED' }`.
  - `NEGOTIATING`: Đang đàm phán giá & điều kiện.
  - `DEPOSIT`: Đã đặt cọc (lưu tham chiếu `deposit_amount_vnd`, `deposit_date` — `OD-11A-04`).
  - `CONTRACTED`: Đã ký hợp đồng công chứng / HĐ thuê.
- **Tập trạng thái Đóng / Kết thúc:**
  - `COMPLETED`: Giao dịch hoàn tất (**terminal — không được reopen**, `OD-11B-04`).
  - `CANCELLED`: Giao dịch/cơ hội bị chủ động chấm dứt (bắt buộc `failure_reason` có cấu trúc + tùy chọn `failure_note`, `OD-11B-03`).
  - `LOST`: Cơ hội giao dịch không thành công (bắt buộc `failure_reason` có cấu trúc + tùy chọn `failure_note`, `OD-11B-03`).

### Danh mục `failure_reason` đề xuất cho MVP (Ngắn gọn, có thể mở rộng — `OD-11B-03`)
- `PRICE_MISMATCH` (Không thống nhất được giá)
- `CUSTOMER_WITHDREW` (Khách đổi ý / dừng nhu cầu)
- `OWNER_WITHDREW` (Chủ nhà đổi ý / bán cho người khác)
- `LEGAL_ISSUE` (Vướng pháp lý / quy hoạch)
- `FINANCING_FAILED` (Không thu xếp được tài chính / vay vốn)
- `OTHER` (Lý do khác — khuyến khích điền `failure_note`)
- *Chỉnh sửa sau đóng:* Cho phép cập nhật `failure_reason` / `failure_note` khi Deal đang ở `LOST`/`CANCELLED` qua `PATCH /api/v1/deals/:id`, bắt buộc ghi lịch sử thay đổi vào `deal_history` (không ghi đè lịch sử cũ).

## 2. Ma trận chuyển trạng thái đã khóa (`OD-11B-03`, `OD-11B-04`)
| Từ trạng thái | Được chuyển sang | Điều kiện bắt buộc |
|---|---|---|
| `NEGOTIATING` | `DEPOSIT`, `CONTRACTED`, `LOST`, `CANCELLED` | `LOST`/`CANCELLED` bắt buộc `failure_reason` |
| `DEPOSIT` | `CONTRACTED`, `COMPLETED`, `CANCELLED`, `NEGOTIATING` | `CANCELLED` bắt buộc `failure_reason` |
| `CONTRACTED` | `COMPLETED`, `CANCELLED` | `CANCELLED` bắt buộc `failure_reason` |
| `COMPLETED` | *(Không cho phép — Terminal)* | `OD-11B-04` cấm reopen `COMPLETED` |
| `LOST` / `CANCELLED` | `NEGOTIATING` *(Reopen)* | Bắt buộc `reopen_reason` (`change_reason`); ghi event mới vào `deal_history`, giữ nguyên toàn bộ history & dữ liệu tài chính cũ (`OD-11B-04`) |

## 3. Các quy tắc cốt lõi
- **Định danh:** Mã tự tăng `DEAL-0001`, `DEAL-0002`... (dùng `property_sequences` pattern).
- **Khách hàng & Tính bất biến (`OD-11A-02`, `OD-11B-06`):** 1 `primary_customer_id` + `co_buyer_notes`. Cả `property_id` và `primary_customer_id` đều **immutable** sau khi tạo Deal (backend từ chối mọi yêu cầu sửa đổi).
- **Nhiều Deal `ACTIVE` (`OD-11B-05`):** Cho phép nhiều Deal `ACTIVE` cùng Property, cùng Customer, hoặc cùng cặp `(Property, Customer)` — **không** tạo unique constraint chặn cứng; trả về cảnh báo không chặn (non-blocking warnings).
- **Độc lập với Property (`OD-11B-07`):** Chuyển Deal sang `DEPOSIT` hay `COMPLETED` **không tự động** `UPDATE properties.availability_status`; UI chỉ hiển thị gợi ý thao tác riêng có xác nhận.
- **Lịch sử (`deal_history`):** Mọi thay đổi `status`, `agreed_price_vnd`, `deposit_amount_vnd`, `deposit_date`, `failure_reason`, `failure_note`, và mỗi lần Reopen đều được ghi append-only vào `deal_history` trong cùng transaction.

# 04 — DEAL LIFECYCLE SPECIFICATION

## 1. Trạng thái chính thức (Locked by `OD-11A-01` & `SD-11A-02`)
Deal bắt đầu từ `NEGOTIATING` (không có `LEAD` hay `QUALIFIED`):
- `NEGOTIATING`: Đang đàm phán giá & điều kiện.
- `DEPOSIT`: Đã đặt cọc (lưu tham chiếu `deposit_amount_vnd`, `deposit_date` — `OD-11A-04`).
- `CONTRACTED`: Đã ký hợp đồng công chứng / HĐ thuê.
- `COMPLETED`: Giao dịch hoàn tất.
- `CANCELLED`: Hủy giao dịch (thường sau `DEPOSIT` hoặc `CONTRACTED`; bắt buộc `failure_reason`).
- `LOST`: Thương lượng thất bại trước khi đặt cọc (bắt buộc `failure_reason`).

## 2. Ma trận chuyển trạng thái đề xuất (Chờ PO chốt ở `OD-11B-03`)
| Từ trạng thái | Được chuyển sang |
|---|---|
| `NEGOTIATING` | `DEPOSIT`, `CONTRACTED`, `LOST`, `CANCELLED` |
| `DEPOSIT` | `CONTRACTED`, `COMPLETED`, `CANCELLED`, `NEGOTIATING` (nếu đàm phán lại) |
| `CONTRACTED` | `COMPLETED`, `CANCELLED` |
| `COMPLETED` | *(Terminal — không tự ý mở lại trừ khi PO duyệt Reopen ở `OD-11B-04`)* |
| `CANCELLED` / `LOST` | *(Terminal trong MVP, hoặc cho phép Reopen về `NEGOTIATING` có lý do — xem `OD-11B-04`)* |

## 3. Các quy tắc cốt lõi
- **Định danh:** Mã tự tăng `DEAL-0001`, `DEAL-0002`... (dùng `property_sequences` pattern).
- **Khách hàng (`OD-11A-02`):** 1 `primary_customer_id` + `co_buyer_notes` (text).
- **Giá:** Lưu `asking_price_vnd` (snapshot từ Property lúc mở Deal, có thể sửa) và `agreed_price_vnd` (giá chốt thương lượng, INTEGER >= 0).
- **Độc lập với Property:** Chuyển Deal sang `DEPOSIT` hay `COMPLETED` **không tự động** `UPDATE properties.availability_status`; UI chỉ hiển thị gợi ý cập nhật trạng thái BĐS.
- **Lịch sử (`deal_history`):** Mọi thay đổi `status`, `agreed_price_vnd`, `deposit_amount_vnd`, `deposit_date`, `failure_reason` đều được ghi append-only vào `deal_history` trong cùng transaction.

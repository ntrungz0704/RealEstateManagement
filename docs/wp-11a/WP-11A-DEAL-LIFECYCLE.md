# WP-11A — DEAL & TRANSACTION LIFECYCLE

## 1. Mục tiêu
Cung cấp thực thể **Deal (`deals`)** đại diện cho một thương vụ giao dịch cụ thể, tách biệt hoàn toàn với `Property.availabilityStatus` và `Customer.pipelineStage`.

## 2. Vòng đời trạng thái đề xuất (Deal Status)
| Giai đoạn | Mã trạng thái đề xuất | Ý nghĩa nghiệp vụ |
|---|---|---|
| Khởi tạo | `QUALIFIED` / `NEGOTIATING` | Khách đã chọn căn cụ thể và bắt đầu đàm phán giá/điều kiện. |
| Đặt cọc | `DEPOSIT` | Hai bên đã ký giấy cọc / chuyển tiền cọc; ghi nhận `deposit_date`, `deposit_amount_vnd`. |
| Hợp đồng | `CONTRACTED` | Đã ký HĐMB / HĐ công chứng hoặc HĐ thuê chính thức. |
| Hoàn tất | `COMPLETED` | Giao dịch hoàn tất (bàn giao/sang tên/đủ điều kiện chốt hoa hồng). |
| Hủy / Thất bại | `CANCELLED` | Hủy giao dịch sau khi đã đặt cọc hoặc ký hợp đồng (bắt buộc ghi `failure_reason`). |
| Mất khách / Không chốt | `LOST` | Thương lượng không thành trước khi đặt cọc (bắt buộc ghi `failure_reason`). |

*(Lưu ý: Các giai đoạn đầu như `LEAD`, `CONTACTED`, `CONSULTING`, `VIEWING` đã được quản lý ở `Customer.pipelineStage` và `PropertyViewing`; chỉ nên mở `Deal` từ bước `NEGOTIATING` trở đi để tránh tạo hàng trăm Deal rác — cần Project Owner xác nhận ở OD-11A-01).*

## 3. Quy tắc nghiệp vụ cốt lõi
- **Cardinality:** 1 Customer có thể có nhiều Deal; 1 Property có thể có nhiều Deal theo thời gian (hoặc nhiều khách cùng thương lượng song song).
- **Độc lập với Property Status:** Property **không tự động** đổi trạng thái khi mở Deal ở bước `NEGOTIATING`. Chỉ gợi ý (không ép tự động) người dùng cập nhật `Property.availabilityStatus` sang `ON_HOLD` (khi `DEPOSIT`) hoặc `TRANSACTED` (khi `COMPLETED`).
- **Lưu trữ giá:** Lưu riêng `asking_price_vnd` (giá chào tại thời điểm mở Deal) và `agreed_price_vnd` (giá chốt thực tế) để tính hoa hồng và phân tích biên độ thương lượng.
- **Mốc thời gian:** `opened_at`, `deposit_date`, `contract_date`, `completed_at`, `closed_at`, `failure_reason`.

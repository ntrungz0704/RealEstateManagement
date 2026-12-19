# 03 — PROPERTY VIEWING SPECIFICATION

## 1. Phân biệt 3 khái niệm (Bắt buộc)
| Khái niệm | Bảng | Bản chất |
|---|---|---|
| **Appointment** | `viewing_appointments` (đã có) | Kế hoạch/lịch hẹn dự kiến (khi nào hẹn gặp). |
| **Property Viewing** | `property_viewings` (WP-11B) | Sự kiện đi xem thực tế đã/đang/không diễn ra + kết quả, phản hồi, giá khách đề xuất. |
| **Reminder / Task** | `crm_tasks` (đã có) | Nhắc việc cần làm trước hoặc sau buổi xem. |

## 2. Quan hệ & Vòng đời Property Viewing (`OD-11B-01`, `OD-11B-02`)
- **Nguyên tắc phân tách cứng (`OD-11B-02`):**
  1. Appointment bị hủy (`CANCELLED`) → **không tạo** `property_viewings`.
  2. Khách không đến (`NO_SHOW`) → Appointment chuyển `NO_SHOW`, **không tạo** `property_viewings`.
  3. Khách thực sự xem BĐS → tạo bản ghi `property_viewings` (và nếu có Appointment liên quan thì chuyển Appointment sang `COMPLETED`).
  4. **Không** sử dụng `NO_SHOW` hoặc `CANCELLED` làm `outcome` của `property_viewings`.
- **Tạo độc lập hoặc từ Appointment (`OD-11B-01`):** `appointment_id` nullable (cho phép ghi nhận buổi xem đột xuất không có lịch hẹn trước). Nếu có `appointment_id`, backend bắt buộc xác minh `appointment.property_id === viewing.property_id` và `appointment.customer_id === viewing.customer_id`.
- **Liên kết Deal (`SD-11A-01`):** `deal_id` nullable — có thể gắn vào Deal đang mở hoặc để trống nếu khách mới đi xem khảo sát.
- **Nhiều lần xem:** Mỗi lần khách đi xem (kể cả xem lại cùng 1 BĐS) là 1 bản ghi `property_viewings` độc lập để bảo toàn lịch sử.
- **Trạng thái / Kết quả chính thức (`outcome` — chỉ cho lượt xem thực tế đã diễn ra):**
  - `INTERESTED` (Quan tâm)
  - `CONSIDERING` (Đang cân nhắc)
  - `OFFERED` (Khách trả giá — kèm `offered_price_vnd`)
  - `NOT_SUITABLE` (Không phù hợp — kèm `rejection_reason`)
- **Phản hồi & Ghi chú:** `interest_level` (1..5, nullable), `offered_price_vnd` (INTEGER >= 0, nullable), `customer_feedback`, `rejection_reason`, `next_action_note`, `guide_name`.
- **Reschedule:** Việc dời lịch hẹn thuộc trách nhiệm `viewing_appointments` (WP-05); `property_viewings` lưu thời điểm xem thực tế (`viewed_at`).

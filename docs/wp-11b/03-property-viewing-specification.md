# 03 — PROPERTY VIEWING SPECIFICATION

## 1. Phân biệt 3 khái niệm (Bắt buộc)
| Khái niệm | Bảng | Bản chất |
|---|---|---|
| **Appointment** | `viewing_appointments` (đã có) | Kế hoạch/lịch hẹn dự kiến (khi nào hẹn gặp). |
| **Property Viewing** | `property_viewings` (WP-11B) | Sự kiện đi xem thực tế đã/đang/không diễn ra + kết quả, phản hồi, giá khách đề xuất. |
| **Reminder / Task** | `crm_tasks` (đã có) | Nhắc việc cần làm trước hoặc sau buổi xem. |

## 2. Quan hệ & Vòng đời Property Viewing
- **Tạo độc lập hoặc từ Appointment:** Một Viewing có thể tạo trực tiếp từ một `viewing_appointment` (gắn `appointment_id`), hoặc ghi nhận trực tiếp cho buổi dẫn khách đột xuất không có lịch hẹn trước (`appointment_id = NULL`, cần PO xác nhận ở `OD-11B-01`).
- **Liên kết Deal (`SD-11A-01`):** `deal_id` nullable — có thể gắn vào Deal đang mở hoặc để trống nếu khách mới đi xem khảo sát.
- **Nhiều lần xem:** Mỗi lần khách đi xem (kể cả xem lại cùng 1 BĐS) là 1 bản ghi `property_viewings` độc lập để bảo toàn lịch sử.
- **Trạng thái / Kết quả đề xuất (`outcome`):**
  - `INTERESTED` (Quan tâm)
  - `CONSIDERING` (Đang cân nhắc)
  - `OFFERED` (Khách trả giá — kèm `offered_price_vnd`)
  - `NOT_SUITABLE` (Không phù hợp — kèm `rejection_reason`)
  - `NO_SHOW` (Khách không đến)
  - `CANCELLED` (Hủy buổi xem)
- **Phản hồi & Ghi chú:** `interest_level` (1..5, nullable), `offered_price_vnd` (INTEGER >= 0, nullable), `customer_feedback`, `rejection_reason`, `next_action_note`, `guide_name`.
- **Reschedule:** Việc dời lịch hẹn thuộc trách nhiệm `viewing_appointments` (đã có ở WP-05); `property_viewings` lưu thời điểm xem thực tế (`viewed_at`).

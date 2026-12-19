# 02 — DOMAIN MODEL & ERD

## 1. Domain Boundaries (Tuân thủ WP-11A)
- **Property:** Tài sản/nguồn hàng trong kho (`availability_status` độc lập với Deal).
- **Customer:** Khách hàng mua/thuê (`pipeline_stage` độc lập với Deal).
- **ViewingAppointment (`viewing_appointments` — đã có):** Lịch hẹn dự kiến (`SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`). `NO_SHOW` và `CANCELLED` thuộc hoàn toàn về Appointment (`OD-11B-02`).
- **CrmTask (`crm_tasks` — đã có):** Nhắc việc / công việc cần làm (Reminder).
- **PropertyViewing (`property_viewings` — mới):** **Chỉ** đại diện cho lượt dẫn khách đi xem BĐS **thực tế đã diễn ra** (`INTERESTED`, `CONSIDERING`, `OFFERED`, `NOT_SUITABLE` — không có `NO_SHOW`/`CANCELLED`, `OD-11B-02`). Liên kết `appointment_id` (nullable, `OD-11B-01`) và `deal_id` (nullable, `SD-11A-01`).
- **Deal (`deals` — mới):** Cơ hội giao dịch giữa 1 `primary_customer_id` (+ `co_buyer_notes`, `OD-11A-02`) và 1 `property_id` (cả hai **immutable** sau tạo, `OD-11B-06`), bắt đầu từ `NEGOTIATING` (`OD-11A-01`, `SD-11A-02`), lưu thông tin đặt cọc dạng tham chiếu (`OD-11A-04`). Cho phép nhiều Deal `ACTIVE` (`NEGOTIATING`, `DEPOSIT`, `CONTRACTED`) song song kèm cảnh báo không chặn (`OD-11B-05`).
- **DealHistory (`deal_history` — mới):** Lịch sử thay đổi trạng thái và các trường thương lượng quan trọng của Deal (append-only).

## 2. Entity Relationship Diagram (Mermaid)
```mermaid
erDiagram
    properties ||--o{ viewing_appointments : "scheduled_for"
    customers ||--o{ viewing_appointments : "attends"
    properties ||--o{ property_viewings : "viewed_in"
    customers ||--o{ property_viewings : "views"
    viewing_appointments |o--o{ property_viewings : "optional_source"
    deals |o--o{ property_viewings : "optional_deal_link"
    properties ||--o{ deals : "subject_of"
    customers ||--o{ deals : "primary_customer"
    deals ||--o{ deal_history : "audit_trail"
```

## 3. Business Invariants
1. `property_viewings`: `customer_id` và `property_id` bắt buộc tồn tại; nếu `deal_id` khác null thì `deal.property_id === property_viewing.property_id` và `deal.primary_customer_id === property_viewing.customer_id` (đề xuất kiểm tra nhất quán).
2. `deals`: `property_id` và `primary_customer_id` bắt buộc tồn tại và chưa soft-delete tại thời điểm tạo Deal.
3. Một `Property` có thể có nhiều `Viewing` và nhiều `Deal` theo thời gian; trạng thái `Property.availability_status` **không tự động** thay đổi khi Deal chuyển trạng thái (chỉ gợi ý thao tác cho người dùng).

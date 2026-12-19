# 10 — TEST STRATEGY & TEST MATRIX

| Layer | Phạm vi kiểm thử bắt buộc (khi triển khai WP-11B) |
|---|---|
| **Unit / Validation** | Zod schema cho Viewing (`interest_level` 1..5, `offered_price_vnd >= 0`, `outcome` enum) & Deal (`status` enum không có `LEAD`/`QUALIFIED`, `asking/agreed/deposit >= 0`, `failure_reason` bắt buộc khi `CANCELLED`/`LOST`). |
| **Appointment / Viewing (`OD-11B-01`, `02`)** | Create/Cancel/NO_SHOW Appointment (xác nhận **không tạo** `property_viewings` cho `NO_SHOW`/`CANCELLED`); Create Viewing không có Appointment (`appointment_id = NULL`); Create Viewing gắn Appointment khớp Property+Customer; reject Appointment lệch Property hoặc Customer (`400`); reject `NO_SHOW`/`CANCELLED` làm Viewing `outcome`. |
| **Deal Lifecycle (`OD-11B-03`, `04`, `05`, `06`)** | Create Deal ở `NEGOTIATING`; reject `LEAD`/`QUALIFIED`; reject sửa immutable `property_id`/`primary_customer_id` (`400`); cho phép nhiều Deal `ACTIVE` cùng Property, cùng Customer, cùng cặp `(Property, Customer)` với `warnings[]` không chặn; `LOST`/`CANCELLED` bắt buộc `failure_reason` (+ `failure_note`); Reopen `LOST`/`CANCELLED` bắt buộc `change_reason` & bảo toàn history cũ; reject Reopen `COMPLETED`. |
| **Property Availability (`OD-11B-07`)** | Deal chuyển `DEPOSIT` hoặc `COMPLETED` **không** tự động đổi `properties.availability_status`; hành động cập nhật Property availability là thao tác riêng có xác nhận. |
| **Integrity & Concurrency (`OD-11B-08`)** | Transaction rollback khi ghi `deal_history` thất bại; kiểm tra lại `status` hiện tại trong transaction trước transition; soft-delete Property/Customer vẫn xem được lịch sử Deal/Viewing; `ON DELETE RESTRICT`; double-submit/retry protection. |
| **WP-11C Carry-forward** | Commission rounding boundaries (floor/ceil/half-up/safe-integer); unique `commission_receipt_id` chống double-counting; Deal reopen không tạo trùng hoặc xóa financial records đã phát sinh. |

# 10 — TEST STRATEGY & TEST MATRIX

| Layer | Phạm vi kiểm thử bắt buộc (khi triển khai WP-11B) |
|---|---|
| **Unit / Validation** | Zod schema cho Viewing (`interest_level` 1..5, `offered_price_vnd >= 0`, `outcome` enum) & Deal (`status` enum không có `LEAD`/`QUALIFIED`, `asking/agreed/deposit >= 0`, `failure_reason` bắt buộc khi `CANCELLED`/`LOST`). |
| **Service & Lifecycle** | Deal khởi tạo ở `NEGOTIATING`; valid transitions (`NEGOTIATING → DEPOSIT → CONTRACTED → COMPLETED`); invalid transitions bị từ chối (`400`/`409`); ghi `deal_history` atomically trong `withDbTransaction`; rollback nếu `deal_history` insert lỗi. |
| **Relationship & Integrity** | Viewing không có Deal (`deal_id = NULL`); Viewing liên kết Deal (kiểm tra khớp `property_id` & `customer_id`); nhiều Viewing cùng Property; nhiều Viewing cùng Customer; nhiều Deal cùng Property/Customer; soft-delete Property/Customer không làm mất lịch sử Viewing/Deal; `Property.availability_status` không tự động thay đổi khi Deal chuyển trạng thái. |
| **API Integration** | Auth `401` cho toàn bộ `/api/v1/viewings/*` và `/api/v1/deals/*`; CRUD + filter + pagination + `404` cho bản ghi không tồn tại/đã soft-delete. |
| **DB Constraints** | SQLite `CHECK` constraints, `UNIQUE` mã `DEAL-*` dưới tạo đồng thời, `ON DELETE RESTRICT` bảo vệ referential integrity, migration idempotent chạy nhiều lần không lỗi. |
| **Frontend & E2E** | Component tests cho `DealsPage`, `DealDetailPage`, `ViewingHistoryPanel`; Browser E2E luồng Viewing → Tạo Deal → Chuyển trạng thái → Hủy/Hoàn tất. |
| **Backup/Restore & Regression** | Xác nhận bảng `deals`, `deal_history`, `property_viewings` được sao lưu & khôi phục trọn vẹn bởi WP-03/WP-09; chạy full regression suite hiện có. |
| **WP-11C Carry-forward** | Commission rounding boundaries (floor/ceil/half-up/safe-integer) & unique `commission_receipt_id` chống double-counting (kiểm thử ở WP-11C). |

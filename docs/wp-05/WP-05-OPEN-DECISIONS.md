# WP-05 — CÁC QUYẾT ĐỊNH CẦN PROJECT OWNER PHÊ DUYỆT

1. **OD-05-01 — Xóa Interaction (`DELETE`):** Hard-delete (như `customer_property_links`) hay soft-delete? *Đề xuất:* Hard-delete (đơn giản, nhất quán với `customer_property_links`).
2. **OD-05-02 — Trạng thái `NO_SHOW` cho Appointment:** Chỉ dùng `SCHEDULED` | `COMPLETED` | `CANCELLED` hay thêm `NO_SHOW`? *Đề xuất:* Thêm `NO_SHOW` để phân biệt khách không đến với hủy lịch.
3. **OD-05-03 — `customerId` trên `crm_tasks`:** Bắt buộc gắn khách hàng hay tùy chọn (cho phép task chung)? *Đề xuất:* Tùy chọn (`nullable`), để người dùng tạo được việc cá nhân/CRM chung.
4. **OD-05-04 — Tự động tạo Interaction khi hoàn thành Appointment/Task:** Tự động ghi 1 bản ghi `customer_interactions` hay tách biệt hoàn toàn? *Đề xuất:* Tách biệt trong WP-05 để tránh dữ liệu rác tự động.

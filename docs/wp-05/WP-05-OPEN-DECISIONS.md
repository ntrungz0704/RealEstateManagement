# WP-05 — CÁC QUYẾT ĐỊNH ĐÃ CHỐT (CLOSED)

| ID | Quyết định | Trạng thái | Kết luận chính thức |
|---|---|---|---|
| `OD-05-01` | Xóa Interaction (`DELETE`) | **APPROVED / CLOSED** | **HARD DELETE** (xóa vĩnh viễn; UI yêu cầu xác nhận; không cascade khi parent bị soft-delete). |
| `OD-05-02` | Trạng thái `NO_SHOW` cho Appointment | **APPROVED / CLOSED** | **INCLUDE `NO_SHOW`**: `SCHEDULED` \| `COMPLETED` \| `CANCELLED` \| `NO_SHOW`. |
| `OD-05-03` | `customerId` trên `crm_tasks` | **APPROVED / CLOSED** | **REQUIRED (`NOT NULL`)**: mọi task phải gắn với 1 khách hàng đang hoạt động; `propertyId` tùy chọn. |
| `OD-05-04` | Tự động tạo Interaction khi hoàn thành Appointment/Task | **APPROVED / CLOSED** | **NO AUTOMATIC CREATION**: hoàn thành appointment/task chỉ cập nhật chính bản ghi đó. |

# 11 — OWNER DECISIONS REQUIRED FOR WP-11B

> **Trạng thái:** `PENDING PROJECT OWNER REVIEW` (Chưa có quyết định nào được tự phê duyệt).

## OD-11B-01 — Ghi nhận Property Viewing không cần Appointment trước
- **Vấn đề:** Có cho phép tạo `property_viewings` trực tiếp với `appointment_id = NULL` (khách đi xem đột xuất) không?
- **Options:** **A (Khuyến nghị):** Cho phép `appointment_id` nullable. **B:** Bắt buộc phải có `viewing_appointment` trước.
- **Impact:** Schema (`appointment_id NULL`), UI (nút "Ghi nhận buổi xem" hoạt động độc lập).

## OD-11B-02 — Phân biệt `CANCELLED` và `NO_SHOW` trên Property Viewing
- **Vấn đề:** Có cần tách rõ `CANCELLED` (hủy trước) và `NO_SHOW` (khách không đến) trong `property_viewings.outcome` không?
- **Options:** **A (Khuyến nghị):** Tách rõ cả 2 giá trị (nhất quán với `viewing_appointments` đã có ở WP-05). **B:** Gộp chung thành `CANCELLED`.
- **Impact:** `outcome` enum & bộ lọc UI.

## OD-11B-03 — Tách `LOST` vs `CANCELLED` & bắt buộc `failure_reason` trên Deal
- **Vấn đề:** Có tách `LOST` (không chốt trước cọc) với `CANCELLED` (hủy sau cọc/hợp đồng) và bắt buộc nhập `failure_reason` khi đóng thất bại không?
- **Options:** **A (Khuyến nghị):** Tách `LOST` & `CANCELLED`, bắt buộc `failure_reason`. **B:** Chỉ dùng 1 trạng thái `CANCELLED`, lý do tùy chọn.
- **Impact:** Deal status enum, transition validation, UI hộp thoại nhập lý do.

## OD-11B-04 — Cho phép mở lại (Reopen) Deal đã đóng
- **Vấn đề:** Một Deal ở trạng thái `LOST` hoặc `CANCELLED` có được phép chuyển ngược về `NEGOTIATING` (kèm lý do ghi vào `deal_history`) không?
- **Options:** **A (Khuyến nghị):** Cho phép Reopen từ `LOST`/`CANCELLED` về `NEGOTIATING` (bắt buộc `change_reason`); riêng `COMPLETED` là trạng thái kết thúc (không reopen). **B:** Không cho reopen bất kỳ Deal nào đã đóng (muốn thương lượng lại phải tạo Deal mới).
- **Impact:** Transition matrix & `PATCH /api/v1/deals/:id/status`.

## OD-11B-05 — Nhiều Deal đang hoạt động cùng Property / cùng Customer
- **Vấn đề:** Có cho phép tạo nhiều Deal đang mở (`NEGOTIATING`/`DEPOSIT`/`CONTRACTED`) trên cùng 1 Property (nhiều khách cùng trả giá) hoặc cùng 1 Customer không?
- **Options:** **A (Khuyến nghị):** Cho phép (có cảnh báo nhẹ trên UI nếu Property đã có Deal ở trạng thái `DEPOSIT`/`CONTRACTED`). **B:** Chặn cứng chỉ 1 Deal mở / Property.
- **Impact:** Validation tầng service & UI warning banner.

## OD-11B-06 — Khóa `property_id` và `primary_customer_id` sau khi tạo Deal
- **Vấn đề:** Sau khi Deal đã được tạo, có cho phép đổi sang BĐS khác hoặc Khách hàng chính khác không?
- **Options:** **A (Khuyến nghị):** Không cho đổi (immutable sau tạo; muốn đổi thì đóng Deal cũ và tạo Deal mới để giữ sạch audit & liên kết viewing/commission). **B:** Cho phép đổi khi còn ở `NEGOTIATING`.
- **Impact:** `PATCH /api/v1/deals/:id` validation.

## OD-11B-07 — Xử lý Property availability khi Deal kết thúc
- **Vấn đề:** Khi Deal chuyển sang `DEPOSIT` hoặc `COMPLETED`, hệ thống có tự động đổi `properties.availability_status` không?
- **Options:** **A (Khuyến nghị):** Không tự động đổi; chỉ hiển thị banner gợi ý người dùng bấm 1 nút để cập nhật trạng thái BĐS. **B:** Tự động đổi sang `ON_HOLD`/`TRANSACTED`.
- **Impact:** Service boundary & UI DealDetailPage.

## OD-11B-08 — Optimistic Concurrency & Idempotency Key
- **Vấn đề:** Trong kiến trúc single-user local-first, có cần `version` column (optimistic locking) hoặc `Idempotency-Key` header cho `POST /deals` và `POST /viewings` trong MVP không?
- **Options:** **A (Khuyến nghị):** Chưa cần `version`/idempotency key ở MVP (đủ dùng với `withDbTransaction` + disable submit button trên UI); bổ sung nếu mở rộng multi-user. **B:** Thêm `version` column ngay từ đầu.
- **Impact:** Schema `deals`/`property_viewings` & API headers.

# 11 — OWNER DECISIONS REQUIRED FOR WP-11B

> **Trạng thái:** `APPROVED BY PROJECT OWNER` (Đã phê duyệt toàn bộ `OD-11B-01`..`OD-11B-08` kèm hiệu chỉnh miền nghiệp vụ cho `OD-11B-02`, `03`, `05`, `08`).

## OD-11B-01 — Viewing without Appointment — `APPROVED: Option A`
- `property_viewings.appointment_id` nullable; nếu có Appointment phải khớp cùng `property_id` và `customer_id` (validate tại backend/service).

## OD-11B-02 — Appointment vs Property Viewing Outcome — `APPROVED WITH DOMAIN CORRECTION`
- `viewing_appointments` là lịch hẹn dự kiến (`SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW` — đã khớp 100% với code hiện tại).
- `property_viewings` **chỉ** đại diện cho lượt xem thực tế đã diễn ra (`INTERESTED`, `CONSIDERING`, `OFFERED`, `NOT_SUITABLE`); **không** dùng `NO_SHOW` hoặc `CANCELLED` trên `property_viewings`; Appointment bị hủy hoặc `NO_SHOW` không tạo `property_viewings`.

## OD-11B-03 — LOST vs CANCELLED — `APPROVED: Option A WITH CLARIFICATIONS`
- Tách `LOST` và `CANCELLED`; bắt buộc `failure_reason` có cấu trúc (hỗ trợ `OTHER`) + `failure_note` tùy chọn; lưu vào `deal_history`; cho phép chỉnh sửa sau đóng có ghi nhận lịch sử.

## OD-11B-04 — Reopen Deal — `APPROVED: Option A`
- Cho phép Reopen từ `LOST`/`CANCELLED` về `NEGOTIATING` (bắt buộc lý do, ghi event mới, giữ nguyên history cũ); cấm Reopen `COMPLETED`; không tự động đảo ngược/xóa/sửa `financial_transactions`/`commission_receipts`.

## OD-11B-05 — Multiple Active Deals — `APPROVED: Option A WITH CLARIFICATIONS`
- Tập `ACTIVE` = `{'NEGOTIATING', 'DEPOSIT', 'CONTRACTED'}`. Cho phép nhiều Deal `ACTIVE` cùng Property, cùng Customer, hoặc cùng cặp `(Property, Customer)` (không unique constraint chặn cứng); hiển thị cảnh báo không chặn.

## OD-11B-06 — Immutable Deal Relationships — `APPROVED: Option A`
- `deals.property_id` và `deals.primary_customer_id` bất biến sau khi tạo; backend từ chối cứng mọi yêu cầu sửa đổi.

## OD-11B-07 — Property Availability Independence — `APPROVED: Option A`
- Deal đạt `DEPOSIT`/`COMPLETED` không tự động đổi `properties.availability_status`; UI chỉ gợi ý hành động riêng có xác nhận.

## OD-11B-08 — Concurrency & Idempotency — `APPROVED: Option A WITH REFINED SCOPE`
- Không thêm `version` optimistic locking phức tạp hoặc idempotency framework tổng quát trong MVP; backend bắt buộc đọc lại `status` hiện tại trong `withDbTransaction` trước mỗi transition, UI khóa submit chống double-submit, và dùng transaction + DB constraints làm lớp bảo vệ chính.

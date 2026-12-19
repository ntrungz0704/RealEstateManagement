# WP-05 — TỔNG QUAN ĐẶC TẢ FOLLOW-UP KHÁCH HÀNG (CRM)

- **Trạng thái:** `READY FOR PROJECT OWNER ACCEPTANCE`
- **Baseline:** `fix/wp-04-final-acceptance-audit` (`074b7a5dd0d1b4a1bf8c70d2cda2649433405268`)
- **Phạm vi đã chốt:**
  1. **Customer Interactions** (`customer_interactions`) — nhật ký tương tác khách hàng (hard-delete, xác nhận trước khi xóa).
  2. **Viewing Appointments** (`viewing_appointments`) — lịch hẹn xem BĐS với 4 trạng thái: `SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`.
  3. **CRM Tasks & Reminders** (`crm_tasks`) — công việc & nhắc việc nội bộ (in-app), bắt buộc gắn `customerId`.
  4. **Không tự động tạo Interaction** khi hoàn thành Appointment hoặc Task.
- **Ngoài phạm vi (Out of Scope):** Google Calendar sync, SMS/Zalo/Email/Push notification, background cron daemon, recurring tasks, RBAC, multi-tenancy, Dashboard KPIs, Shortlist, Collection, Backup/Restore HTTP API.

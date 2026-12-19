# WP-06 — TỔNG QUAN ĐẶC TẢ DASHBOARD (`/`)

- **Trạng thái:** `PROPOSED — AWAITING PROJECT OWNER APPROVAL`
- **Baseline:** `main` (`29f3d7e57f9542c537d0f00e1ca60accccdf73ea`)
- **Mục tiêu:** Thay thế `PlaceholderPage` tại `/` bằng bảng điều khiển vận hành hằng ngày cho môi giới/quản lý nguồn hàng bất động sản đơn người dùng (local-first, Vietnamese-first).
- **Trong phạm vi (MVP):**
  1. KPI vận hành thực tế: Tổng BĐS đang hoạt động, Tổng khách hàng đang hoạt động, Lịch hẹn hôm nay (`SCHEDULED`), Việc quá hạn (`OPEN` & `dueAt < now`).
  2. Lịch hẹn sắp tới (hôm nay & sắp tới, lọc `SCHEDULED`).
  3. Công việc cần xử lý (quá hạn & đến hạn hôm nay, `OPEN`).
  4. Tổng quan nguồn hàng theo `availabilityStatus` & `verificationStatus`.
  5. Thao tác nhanh (điều hướng tới `/properties`, `/customers`, `/import`, `/sources`).
- **Ngoài phạm vi:** Shortlist (`/shortlist`), Collection (`/collection`), Backup/Restore UI (`/settings`), doanh thu/hoa hồng, biểu đồ xu hướng giả lập, RBAC, multi-tenant.

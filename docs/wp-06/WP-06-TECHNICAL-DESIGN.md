# WP-06 — THIẾT KẾ KỸ THUẬT

- **Backend (`app/backend/src/modules/dashboard/`):**
  - `dashboard.service.ts`: `DashboardService(client)` thực thi các truy vấn `SELECT COUNT(*)` và `LIMIT 5` tham số hóa, loại trừ `deleted_at IS NOT NULL` trên `properties` và `customers`.
  - `dashboard.routes.ts`: `GET /api/v1/dashboard/summary` với `requireAuth`, đăng ký trong `app.ts`.
- **Frontend (`app/frontend/src/modules/dashboard/`):**
  - `dashboardApi.ts` + `DashboardPage.tsx`, thay thế `PlaceholderPage` tại `/` trong `App.tsx`.
- **Bảo mật & Hiệu năng:** Read-only, `requireAuth`, không N+1 query, payload gọn (< 20KB).

# WP-06 — KẾ HOẠCH TRIỂN KHAI

1. **Phase 1 (S):** Backend `modules/dashboard/` (`dashboard.service.ts`, `dashboard.routes.ts`, đăng ký `app.ts`) + `dashboard.test.ts`.
2. **Phase 2 (M):** Frontend `modules/dashboard/` (`dashboardApi.ts`, `DashboardPage.tsx`, cập nhật `App.tsx` route `/`) + `dashboard.test.tsx`.
3. **Phase 3 (S):** Chạy full regression (`npm.cmd test`, `typecheck`, `lint`, `build`, `git diff --check`).

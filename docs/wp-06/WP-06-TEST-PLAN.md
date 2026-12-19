# WP-06 — KẾ HOẠCH KIỂM THỬ (TEST PLAN)

1. **Backend (`dashboard.test.ts`):**
   - `401` khi chưa đăng nhập.
   - Đếm chính xác `activeProperties`, `activeCustomers` (loại trừ soft-delete).
   - Đếm `todayAppointments` theo ranh giới ngày `Asia/Ho_Chi_Minh` (`SCHEDULED` only).
   - Đếm `overdueTasks` (`OPEN` & `dueAt < now`, loại trừ `DONE` và `dueAt IS NULL`).
   - Empty DB trả về `0` và mảng rỗng.
2. **Frontend (`dashboard.test.tsx`):**
   - Loading, Empty, Error (+Retry), KPI cards, Upcoming appointments, Attention tasks, và điều hướng click.
3. **Regression:** Toàn bộ backend, frontend, `typecheck`, `lint`, `build`, `git diff --check`.

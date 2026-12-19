# WP-07 — KHẢO SÁT HIỆN TRẠNG (DISCOVERY)

## 1. Repository & Baseline
- **Repository:** `ntrungz0704/RealEstateManagement`
- **Main SHA:** `d60bd1ca065f9afdfb237342bf9f4e4ff6bf928c`
- **Docs Branch:** `docs/wp-07-shortlist-specification`

## 2. Hiện trạng triển khai liên quan (VERIFIED)
- **Frontend Route:** `app/frontend/src/App.tsx` (L137-145) hiện tại route `/shortlist` đang render `<PlaceholderPage title={vi.navItems.shortlist} screenId="SHRT-001" />`.
- **Property Module:** Đã có CRUD đầy đủ (`properties` table với `deleted_at`, `availability_status`, `code`, `title`, `price`, `area`, `transaction_type`, `property_type_code`), verification (`property_verifications`), history (`property_history`), và search/filter (`GET /api/v1/properties`).
- **Customer CRM & Follow-up:** Đã có `customers`, `customer_properties` (liên kết khách hàng - BĐS), `customer_interactions`, `viewing_appointments`, `crm_tasks`.
- **Dashboard (WP-06):** Đã triển khai tại `/` với 4 KPIs và quick actions.
- **Auth:** `requireAuth` middleware bảo vệ toàn bộ `/api/v1/*`.
- **Design System:** `AppShell`, `PageContainer`, `PageHeader`, `DataTable`, Tailwind CSS, Radix UI/shadcn.

## 3. Khoảng trống cần giải quyết
- Chưa có bảng `shortlists` hoặc `shortlist_items` trong database.
- Chưa có backend module `shortlist` và API endpoints.
- Chưa có `ShortlistPage` thay thế `PlaceholderPage` tại `/shortlist`.
- Chưa có nút "Thêm vào Shortlist" trên `PropertyListPage` hoặc `PropertyDetailPage`.
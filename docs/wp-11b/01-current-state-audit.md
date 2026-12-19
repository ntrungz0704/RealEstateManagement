# 01 — CURRENT STATE AUDIT (CODEBASE & DOMAIN)

> **Baseline kiểm toán:** `main` @ `a8411b097c53a264c0a28df1ae589f1ec6a06a43`

## 1. Existing Entities & Database Tables (Verified in `app/backend/src/core/db/schema.ts`)
| Module | Bảng hiện có | Trạng thái | Ghi chú tái sử dụng cho WP-11B |
|---|---|---|---|
| **Properties** | `properties`, `property_locations`, `property_features`, `property_media`, `property_verifications`, `property_history`, `property_sequences` | Đã có | Tái sử dụng `properties.id` (FK), `property_sequences` pattern cho mã `DEAL-*`, `property_history` pattern cho `deal_history`. Soft-delete qua `deleted_at`. |
| **Customers** | `customers`, `customer_property_links` | Đã có | Tái sử dụng `customers.id` (FK), đồng bộ gợi ý với `customer_property_links`. Soft-delete qua `deleted_at`. |
| **Follow-up** | `customer_interactions`, `viewing_appointments`, `crm_tasks` | Đã có | **`viewing_appointments`** = Lịch hẹn dự kiến (`customer_id`, `property_id`, `scheduled_at`, `status`, `notes`). **Xác minh code thực tế (`followup.schemas.ts:13-16`, `OD-05-02`):** enum `viewing_appointments.status` hiện tại đã dùng đúng 4 giá trị `SCHEDULED`, `COMPLETED`, `CANCELLED`, `NO_SHOW` → **100% tương thích ngược với `OD-11B-02`**, không cần migration đổi enum. **`crm_tasks`** = Nhắc việc/công việc. `property_viewings` liên kết `appointment_id` (nullable). |
| **Shortlist** | `shortlist_items` | Đã có | Độc lập, không bị ảnh hưởng. |
| **Backup/Restore** | WP-03 Engine + WP-09 `/settings` | Đã có | Toàn bộ bảng mới trong `app.sqlite` tự động được backup/restore. |
| **Property Viewings** | `property_viewings` | **`NOT FOUND`** | Cần thiết kế mới trong WP-11B. |
| **Deals** | `deals`, `deal_history` | **`NOT FOUND`** | Cần thiết kế mới trong WP-11B. |
| **Finance / Commission** | `commission_agreements`, `commission_receipts`, `financial_transactions` | **`NOT FOUND`** | Thuộc WP-11C; WP-11B chỉ giữ sạch ranh giới tích hợp. |

## 2. Existing APIs & UI Conventions
- **Backend:** Fastify REST `/api/v1/*`, `createRequireAuth(authService)` (single-user session cookie), `withDbTransaction()` (`app/backend/src/core/db/transaction.ts`), Zod validation, chuẩn response `{ ok: true, data }` / `{ ok: false, error: { code, message } }`.
- **Frontend:** React + TypeScript + Vite + Tailwind + Radix/shadcn + TanStack Query/Table; sử dụng full-page detail/edit có nút Quay lại cho form nghiệp vụ dài (không dùng modal nhỏ chật chội).

## 3. Gaps & Technical Debt
- `viewing_appointments` hiện chỉ có `status` (`SCHEDULED`/`COMPLETED`/`CANCELLED`/`NO_SHOW`) và `notes`, không lưu được kết quả đánh giá chi tiết từng buổi xem thực tế (`outcome`, `interest_level`, `offered_price_vnd`, `customer_feedback`, `rejection_reason`).
- Chưa có bảng `deals` nên người môi giới phải tự ghi nhớ thương lượng/đặt cọc trong `customers.notes` hoặc `properties.notes`.

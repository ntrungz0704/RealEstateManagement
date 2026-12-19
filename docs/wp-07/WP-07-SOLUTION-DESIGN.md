# WP-07 — THIẾT KẾ GIẢI PHÁP (SOLUTION DESIGN — FINAL)

## 1. Database Design
Bảng `shortlist_items` (không dùng `shortlist_id` theo `OD-07-01`):
- `id`: `TEXT PRIMARY KEY` (UUID)
- `property_id`: `TEXT NOT NULL UNIQUE REFERENCES properties(id) ON DELETE RESTRICT` (`TP-07-01`, `TP-07-04`)
- `note`: `TEXT` (nullable, tối đa 500 ký tự theo `OD-07-04`, `TP-07-05`)
- `created_at`: `TEXT NOT NULL` (ISO UTC)
- `updated_at`: `TEXT NOT NULL` (ISO UTC)
- **Index:** `idx_shortlist_items_created_at ON shortlist_items(created_at DESC, id ASC)`.
- **Backup/Restore:** Tự động nằm trong SQLite `VACUUM INTO` (`TP-07-06`).

## 2. API Contracts (`/api/v1/shortlist`, yêu cầu `requireAuth`)
- `GET /api/v1/shortlist`: Trả `{ items: ShortlistItemDto[] }` sắp xếp `created_at DESC, id ASC`, dùng `LEFT JOIN properties` không lọc `deleted_at IS NULL`, kèm `propertyDeleted`, `propertyMissing`, `availabilityStatus`, `note`.
- `POST /api/v1/shortlist`: Body `{ propertyId, note? }`. Trim/chuẩn hóa `note`. Kiểm tra Property tồn tại & `deleted_at IS NULL` (`404` nếu không). Bắt `UNIQUE` constraint -> `409 SHORTLIST_ITEM_EXISTS`. Trả `201`.
- `PATCH /api/v1/shortlist/:propertyId`: Body `{ note }` (`string | null`). Trim/chuẩn hóa rỗng -> `null`, tối đa 500 ký tự (`400`). Trả `404` nếu không có trong Shortlist.
- `DELETE /api/v1/shortlist/:propertyId`: Xóa khỏi `shortlist_items` (`404` nếu không tồn tại). Không xóa `properties` hay dữ liệu CRM.

## 3. UX/UI Specification
- **Route `/shortlist`:** `ShortlistPage` trong `PageContainer` + `PageHeader`, đầy đủ Loading, Empty, Error (+ Retry), Note editing, Remove confirmation, badge `BĐS đã xóa`.
- **Responsive:** `1440px`/`1280px`/`1024px` (bảng đầy đủ cột), `768px`/`390px`/`360px` (`overflow-x-auto` / card stack, nút thao tác rõ ràng).
- **`PropertyDetailPage` (`TP-07-07`):** Nút Thêm/Gỡ Shortlist, hiển thị trạng thái đã lưu, loading state, xử lý `409`, invalidate query, vô hiệu hóa Thêm nếu Property đã soft-delete.
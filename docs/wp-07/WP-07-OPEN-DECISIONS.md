# WP-07 — QUYẾT ĐỊNH & CHÍNH SÁCH KỸ THUẬT ĐÃ CHỐT

## 1. Quyết định nghiệp vụ (APPROVED BY PROJECT OWNER)

- **`OD-07-01` — Shortlist Model:** Chỉ có một Shortlist mặc định duy nhất cho người dùng (`shortlist_items` với `property_id UNIQUE`), không tạo nhiều Shortlist, không đặt tên, không dùng `customer_properties` và không đồng nhất với Collection (WP-08). — **APPROVED**
- **`OD-07-02` — Duplicate Add Behavior:** Khi thêm Property đã có trong Shortlist, backend trả `HTTP 409 Conflict` (`SHORTLIST_ITEM_EXISTS`), không tạo bản ghi thứ hai, DB `UNIQUE(property_id)` là lớp bảo vệ cuối cùng, frontend hiển thị thông báo dễ hiểu. — **APPROVED**
- **`OD-07-03` — Soft-deleted Property Behavior:** Khi Property bị soft-delete (`deleted_at IS NOT NULL`), giữ nguyên `shortlist_items`, hiển thị badge `BĐS đã xóa`, cho phép xóa khỏi Shortlist, ẩn/chặn thao tác không hợp lệ; nếu Property được restore thì tiếp tục hoạt động bình thường. — **APPROVED**
- **`OD-07-04` — Optional Note:** Mỗi Shortlist item có `note` nullable (tối đa 500 ký tự, trim whitespace, chuỗi rỗng sau trim chuẩn hóa thành `null`), không tự động tạo Interaction/Task/PropertyHistory. — **APPROVED**

## 2. Chính sách kỹ thuật (LOCKED)

- **`TP-07-01` — Property Hard-delete Referential Integrity:** `property.service.ts` chỉ dùng soft-delete (`deleted_at`), không hỗ trợ hard-delete `properties`. Khóa FK `property_id REFERENCES properties(id) ON DELETE RESTRICT` để bảo toàn lịch sử và chống orphan record.
- **`TP-07-02` — Property Soft-delete Query Behavior:** `GET /api/v1/shortlist` dùng `LEFT JOIN properties p ON p.id = s.property_id` và KHÔNG lọc `p.deleted_at IS NULL`, trả về `propertyDeleted: p.deleted_at !== null` và `propertyMissing: p.id === null`.
- **`TP-07-03` — Property Availability Changes:** Không tự động xóa hoặc sửa `note` khi `availability_status` thay đổi; hiển thị `availabilityStatus` hiện tại từ `properties`.
- **`TP-07-04` — Duplicate Insertion:** Bắt buộc `UNIQUE(property_id)` ở SQLite; bắt lỗi `SQLITE_CONSTRAINT_UNIQUE` / `2067` (kể cả concurrent requests) và ánh xạ thành `HTTP 409` với `error.code = "SHORTLIST_ITEM_EXISTS"`.
- **`TP-07-05` — Note Validation:** `note` là `string | null`, trim khoảng trắng đầu/cuối, chuỗi rỗng sau trim -> `null`, tối đa `500` ký tự (trả `400 VALIDATION_ERROR` nếu vượt quá).
- **`TP-07-06` — Backup/Restore Integration:** `backup.service.ts:228` dùng `VACUUM INTO` sao lưu toàn bộ file SQLite nên `shortlist_items` tự động được backup/restore cùng FK integrity.
- **`TP-07-07` — PropertyDetail Integration:** `PropertyDetailPage` hiển thị trạng thái đã lưu Shortlist hay chưa, hỗ trợ Thêm/Gỡ, loading state, xử lý `409`, invalidate query sau mutation, và khóa nút Thêm nếu Property đã soft-delete.
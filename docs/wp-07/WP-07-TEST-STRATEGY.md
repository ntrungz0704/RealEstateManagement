# WP-07 — CHIẾN LƯỢC KIỂM THỬ & TIÊU CHÍ CHẤP NHẬN (TEST STRATEGY)

## 1. Backend Test Cases (Proposed)
1. `requireAuth`: Trả về `401` khi chưa đăng nhập trên tất cả endpoint `/api/v1/shortlist`.
2. Thêm BĐS hợp lệ vào Shortlist (`201`) và kiểm tra danh sách trả về.
3. Chặn thêm BĐS không tồn tại (`404`) hoặc đã bị soft-delete (`404`/`400`).
4. Duplicate handling (`OD-07-02`): Trả về `409 SHORTLIST_ITEM_EXISTS` (hoặc `200` nếu chọn Phương án B).
5. Cập nhật `note` (`PATCH`) và validate độ dài tối đa 500 ký tự (`400`).
6. Gỡ BĐS khỏi Shortlist (`DELETE`) không làm thay đổi bảng `properties`.
7. Hiển thị BĐS đã soft-delete sau khi đã thêm vào Shortlist (`OD-07-03`).

## 2. Frontend Test Cases (Proposed)
1. Render loading, empty state (kèm nút sang `/properties`), error state (+ retry).
2. Render danh sách Shortlist, badge trạng thái BĐS và badge `"BĐS đã xóa"`.
3. Sửa ghi chú và gỡ BĐS khỏi Shortlist (có xác nhận hoặc phản hồi UI rõ ràng).
4. Kiểm tra responsive tại `1440px`, `1280px`, `1024px`, `768px`, `390px`, `360px` (nếu có browser E2E).

## 3. Regression Scope
Chạy toàn bộ suite hiện có: WP-03 Backup/Restore, WP-04 Customer CRM, WP-05 Follow-up, WP-06 Dashboard, Property CRUD, Source, Search, Verification, History, Import, Auth.

## 4. Acceptance Criteria (Proposed — Chờ Project Owner phê duyệt)
- `AC-WP07-01`: Tất cả API `/api/v1/shortlist` yêu cầu `requireAuth` (`401`).
- `AC-WP07-02`: Không thể thêm BĐS không tồn tại hoặc `deleted_at IS NOT NULL` vào Shortlist.
- `AC-WP07-03`: Xử lý duplicate đúng theo quyết định `OD-07-02`.
- `AC-WP07-04`: Xóa item khỏi Shortlist không ảnh hưởng dữ liệu `properties` hoặc CRM.
- `AC-WP07-05`: `/shortlist` render `ShortlistPage` với đầy đủ loading/empty/error states.
- `AC-WP07-06`: Toàn bộ backend tests, frontend tests, `typecheck`, `lint`, `build`, `git diff --check` đạt `exit code 0`.
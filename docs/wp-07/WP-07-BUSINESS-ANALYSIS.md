# WP-07 — PHÂN TÍCH NGHIỆP VỤ (BUSINESS ANALYSIS — FINAL)

## 1. Mục tiêu sản phẩm
**Shortlist (`/shortlist`)** là danh sách theo dõi BĐS cá nhân duy nhất của người dùng đơn (single-user) (`OD-07-01`), tách biệt với `customer_properties` (WP-04) và `Collection` (WP-08).

## 2. Ma trận Business Rules (APPROVED)
| Scenario | Approved Behavior | Reference |
|---|---|---|
| Add property | Thêm vào `shortlist_items` (`201 Created`); từ chối nếu Property không tồn tại hoặc đã soft-delete (`404`) | `OD-07-01`, `TP-07-02` |
| Add duplicate property | Trả `409 Conflict` (`SHORTLIST_ITEM_EXISTS`); DB `UNIQUE(property_id)` chống race condition | `OD-07-02`, `TP-07-04` |
| Remove property | Hard delete khỏi `shortlist_items` (`200`/`204`); không ảnh hưởng `properties` hay CRM | `OD-07-01` |
| Property soft deleted | Giữ item trong Shortlist, hiển thị badge `BĐS đã xóa`, chỉ cho phép xóa khỏi Shortlist | `OD-07-03`, `TP-07-02` |
| Property restored | Item tiếp tục hoạt động bình thường | `OD-07-03` |
| Property unavailable | Giữ item, hiển thị `availability_status` hiện tại | `TP-07-03` |
| Optional Note | `note` nullable, trim whitespace, rỗng -> `null`, tối đa 500 ký tự; không ghi Interaction/Task/History | `OD-07-04`, `TP-07-05` |
| Empty shortlist | Hiển thị empty state kèm nút điều hướng sang `/properties` | `AC-WP07-05` |
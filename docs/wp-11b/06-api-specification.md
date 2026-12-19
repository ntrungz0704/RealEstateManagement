# 06 — API SPECIFICATION (REST `/api/v1`)

> **Auth:** Tất cả endpoint yêu cầu `createRequireAuth(authService)` (single-user session cookie, trả `401` nếu chưa đăng nhập).

## 1. Property Viewing Endpoints
| Method | Endpoint | Purpose | Key Validation & Errors |
|---|---|---|---|
| `GET` | `/api/v1/viewings` | Danh sách viewing (lọc `customerId`, `propertyId`, `dealId`, `outcome`, `from`, `to`, phân trang) | `400` nếu filter/date không hợp lệ |
| `POST` | `/api/v1/viewings` | Ghi nhận 1 lượt dẫn khách đi xem BĐS | Bắt buộc `customerId`, `propertyId`, `viewedAt`; kiểm tra `customer` & `property` chưa soft-delete (`404`); nếu có `dealId` kiểm tra khớp `propertyId` & `customerId` (`400`); bọc `withDbTransaction` |
| `GET` | `/api/v1/viewings/:id` | Chi tiết 1 lượt xem | `404` nếu không tồn tại / đã soft-delete |
| `PATCH` | `/api/v1/viewings/:id` | Cập nhật kết quả, phản hồi, `offeredPriceVnd`, `dealId`, hủy buổi xem | `400` nếu `interestLevel` ngoài `1..5` hoặc `offeredPriceVnd < 0`; `404` nếu không tồn tại |
| `DELETE` | `/api/v1/viewings/:id` | Soft-delete 1 lượt xem (`deleted_at`) | `404` nếu không tồn tại |

## 2. Deal Lifecycle Endpoints
| Method | Endpoint | Purpose | Key Validation & Errors |
|---|---|---|---|
| `GET` | `/api/v1/deals` | Danh sách Deal (lọc `status`, `propertyId`, `customerId`, `transactionType`, `q`, phân trang) | `400` nếu enum không hợp lệ |
| `POST` | `/api/v1/deals` | Tạo Deal mới (mặc định `status = 'NEGOTIATING'`, sinh mã `DEAL-*`) | Bắt buộc `propertyId`, `primaryCustomerId`; kiểm tra tồn tại & chưa soft-delete (`404`); ghi `deal_history` trong cùng `withDbTransaction` |
| `GET` | `/api/v1/deals/:id` | Chi tiết Deal kèm danh sách `property_viewings` liên kết và `deal_history` | `404` nếu không tồn tại |
| `PATCH` | `/api/v1/deals/:id` | Cập nhật thông tin thương lượng (`agreedPriceVnd`, `coBuyerNotes`, `depositAmountVnd`, `depositDate`, `contractDate`, `notes`) | Không cho phép đổi `propertyId` / `primaryCustomerId` tùy tiện (xem `OD-11B-06`); ghi `deal_history` trong `withDbTransaction` |
| `PATCH` | `/api/v1/deals/:id/status` | Chuyển trạng thái Deal theo transition matrix | `400` / `409` nếu transition không hợp lệ hoặc thiếu `failureReason` khi `CANCELLED`/`LOST`; ghi `deal_history` trong `withDbTransaction` |
| `DELETE` | `/api/v1/deals/:id` | Soft-delete Deal (`deleted_at`) | `404` nếu không tồn tại |

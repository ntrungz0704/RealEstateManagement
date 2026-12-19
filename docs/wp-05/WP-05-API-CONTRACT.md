# WP-05 — ĐẶC TẢ API CONTRACT (`/api/v1`)

Tất cả endpoint bắt buộc `requireAuth` (`401` nếu chưa đăng nhập) và trả về lỗi chuẩn `{ error: { code, message } }`.

## 1. Customer Interactions
- `GET /api/v1/customers/:id/interactions` — Query: `page`, `pageSize`, `type`. Trả về `{ items, total, page, pageSize }`.
- `POST /api/v1/customers/:id/interactions` — Body: `{ type, content, occurredAt?, propertyId? }` → `201`. (`404` nếu customer/property không tồn tại hoặc đã soft-delete).
- `PATCH /api/v1/customers/:id/interactions/:interactionId` — Body: `{ type?, content?, occurredAt?, propertyId? }` → `200`. (`400` nếu body rỗng, `404` nếu không thuộc customer).
- `DELETE /api/v1/customers/:id/interactions/:interactionId` — Hard-delete bản ghi → `200 { deleted: true }`.

## 2. Viewing Appointments
- `GET /api/v1/appointments` — Query: `page`, `pageSize`, `status` (`SCHEDULED`|`COMPLETED`|`CANCELLED`|`NO_SHOW`), `customerId`, `propertyId`, `from`, `to`.
- `POST /api/v1/appointments` — Body: `{ customerId, propertyId, scheduledAt, notes? }` → `201` (status mặc định `SCHEDULED`).
- `GET /api/v1/appointments/:id` → `200` (`404` nếu không thấy).
- `PATCH /api/v1/appointments/:id` — Body: `{ scheduledAt?, status?, notes? }` → `200` (`400` nếu status không hợp lệ; không tự động tạo interaction).
- `DELETE /api/v1/appointments/:id` → `200 { deleted: true }`.

## 3. CRM Tasks
- `GET /api/v1/tasks` — Query: `page`, `pageSize`, `status` (`OPEN`|`DONE`), `priority`, `customerId`, `overdueOnly`, `dueTodayOnly`.
- `POST /api/v1/tasks` — Body: `{ title, customerId, description?, propertyId?, dueAt?, priority? }` → `201` (`customerId` bắt buộc; `404` nếu customer hoặc property đã soft-delete).
- `GET /api/v1/tasks/:id` → `200`.
- `PATCH /api/v1/tasks/:id` — Body: `{ title?, description?, dueAt?, status?, priority?, customerId?, propertyId? }` → `200` (không tự động tạo interaction khi `DONE`).
- `DELETE /api/v1/tasks/:id` → `200 { deleted: true }`.

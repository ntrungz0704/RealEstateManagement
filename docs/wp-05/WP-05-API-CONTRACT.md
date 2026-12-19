# WP-05 — ĐẶC TẢ API CONTRACT (`/api/v1`)

Tất cả endpoint bắt buộc `requireAuth` (`401` nếu chưa đăng nhập) và trả về lỗi chuẩn `{ error: { code, message } }`.

## 1. Customer Interactions
- `GET /api/v1/customers/:id/interactions` — Query: `page`, `pageSize`, `type`. Trả về `{ items, total, page, pageSize }`.
- `POST /api/v1/customers/:id/interactions` — Body: `{ type, content, occurredAt?, propertyId? }` → `201`. (`404` nếu customer/property không tồn tại hoặc đã soft-delete).
- `PATCH /api/v1/customers/:id/interactions/:interactionId` — Body: `{ type?, content?, occurredAt?, propertyId? }` → `200`. (`400` nếu body rỗng, `404` nếu không thuộc customer).
- `DELETE /api/v1/customers/:id/interactions/:interactionId` → `200 { deleted: true }`.

## 2. Viewing Appointments
- `GET /api/v1/appointments` — Query: `page`, `pageSize`, `status`, `customerId`, `propertyId`, `from`, `to`.
- `POST /api/v1/appointments` — Body: `{ customerId, propertyId, scheduledAt, notes? }` → `201`.
- `GET /api/v1/appointments/:id` → `200` (`404` nếu không thấy).
- `PATCH /api/v1/appointments/:id` — Body: `{ scheduledAt?, status?, notes? }` → `200`.
- `DELETE /api/v1/appointments/:id` → `200 { deleted: true }`.

## 3. CRM Tasks
- `GET /api/v1/tasks` — Query: `page`, `pageSize`, `status`, `priority`, `customerId`, `overdueOnly`, `dueTodayOnly`.
- `POST /api/v1/tasks` — Body: `{ title, description?, customerId?, propertyId?, dueAt?, priority? }` → `201`.
- `GET /api/v1/tasks/:id` → `200`.
- `PATCH /api/v1/tasks/:id` — Body: `{ title?, description?, dueAt?, status?, priority?, customerId?, propertyId? }` → `200`.
- `DELETE /api/v1/tasks/:id` → `200 { deleted: true }`.

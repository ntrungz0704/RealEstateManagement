# WP-05 — THIẾT KẾ CƠ SỞ DỮ LIỆU & ERD

## 1. ERD (Mermaid)
```mermaid
erDiagram
  customers ||--o{ customer_interactions : "has (NOT NULL)"
  properties ||--o{ customer_interactions : "optional"
  customers ||--o{ viewing_appointments : "attends (NOT NULL)"
  properties ||--o{ viewing_appointments : "viewed_at (NOT NULL)"
  customers ||--o{ crm_tasks : "assigned_to (NOT NULL)"
  properties ||--o{ crm_tasks : "optional"
```

## 2. Bảng đề xuất (SQLite WAL + Drizzle ORM)
1. **`customer_interactions`**: `id` (TEXT PK), `customer_id` (TEXT NOT NULL REFERENCES `customers(id)`), `property_id` (TEXT REFERENCES `properties(id)`), `type` (TEXT NOT NULL), `content` (TEXT NOT NULL), `occurred_at` (TEXT NOT NULL), `created_at` (TEXT NOT NULL), `updated_at` (TEXT NOT NULL).
   - Hard-delete (`DELETE FROM customer_interactions WHERE id = ?`). Không `ON DELETE CASCADE` để bảo toàn lịch sử khi `customers`/`properties` bị soft-delete.
   - Index: `idx_interactions_customer_occurred (customer_id, occurred_at DESC)`.
2. **`viewing_appointments`**: `id` (TEXT PK), `customer_id` (TEXT NOT NULL REFERENCES `customers(id)`), `property_id` (TEXT NOT NULL REFERENCES `properties(id)`), `scheduled_at` (TEXT NOT NULL), `status` (TEXT NOT NULL DEFAULT `'SCHEDULED'`), `notes` (TEXT), `created_at` (TEXT NOT NULL), `updated_at` (TEXT NOT NULL).
   - `status` thuộc `('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')`.
   - Indexes: `idx_appointments_status_scheduled (status, scheduled_at ASC)`, `idx_appointments_customer (customer_id)`, `idx_appointments_property (property_id)`.
3. **`crm_tasks`**: `id` (TEXT PK), `customer_id` (TEXT NOT NULL REFERENCES `customers(id)`), `property_id` (TEXT REFERENCES `properties(id)`), `title` (TEXT NOT NULL), `description` (TEXT), `due_at` (TEXT), `status` (TEXT NOT NULL DEFAULT `'OPEN'`), `priority` (TEXT NOT NULL DEFAULT `'MEDIUM'`), `completed_at` (TEXT), `created_at` (TEXT NOT NULL), `updated_at` (TEXT NOT NULL).
   - Indexes: `idx_tasks_status_due (status, due_at ASC)`, `idx_tasks_customer (customer_id)`.

## 3. Migration & WP-03 Compatibility
- Thêm `applyFollowUpMigrations(client)` vào `app/backend/src/core/db/migrate.ts` với `CREATE TABLE IF NOT EXISTS` và `CREATE INDEX IF NOT EXISTS` (idempotent).
- Tương thích hoàn toàn với `VACUUM INTO` của WP-03 Backup/Restore.

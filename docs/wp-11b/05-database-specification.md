# 05 — DATABASE SPECIFICATION (NO MIGRATION IN DISCOVERY)

> **Lưu ý:** Tài liệu này là thiết kế schema đề xuất; **không** tạo hoặc chạy migration trong giai đoạn Discovery.

## 1. Bảng `deals`
| Column | SQLite Type | Null | Default | Constraint / Index |
|---|---|---|---|---|
| `id` | `TEXT` | NOT NULL | UUID | `PRIMARY KEY` |
| `code` | `TEXT` | NOT NULL | `DEAL-xxxx` | `UNIQUE` |
| `property_id` | `TEXT` | NOT NULL | — | `REFERENCES properties(id) ON DELETE RESTRICT`, `INDEX idx_deals_property` |
| `primary_customer_id` | `TEXT` | NOT NULL | — | `REFERENCES customers(id) ON DELETE RESTRICT`, `INDEX idx_deals_customer` |
| `co_buyer_notes` | `TEXT` | NULL | `NULL` | Theo `OD-11A-02` |
| `transaction_type` | `TEXT` | NOT NULL | `'SALE'` | `CHECK (transaction_type IN ('SALE','RENT'))` |
| `status` | `TEXT` | NOT NULL | `'NEGOTIATING'` | `CHECK (status IN ('NEGOTIATING','DEPOSIT','CONTRACTED','COMPLETED','CANCELLED','LOST'))`, `INDEX idx_deals_status` |
| `asking_price_vnd` | `INTEGER` | NULL | `NULL` | `CHECK (asking_price_vnd IS NULL OR asking_price_vnd >= 0)` |
| `agreed_price_vnd` | `INTEGER` | NULL | `NULL` | `CHECK (agreed_price_vnd IS NULL OR agreed_price_vnd >= 0)` |
| `deposit_amount_vnd` | `INTEGER` | NULL | `NULL` | Tham chiếu (`OD-11A-04`), `>= 0` |
| `deposit_date` | `TEXT` | NULL | `NULL` | ISO `YYYY-MM-DD` |
| `contract_date` | `TEXT` | NULL | `NULL` | ISO `YYYY-MM-DD` |
| `opened_at` | `TEXT` | NOT NULL | ISO UTC | — |
| `completed_at` | `TEXT` | NULL | `NULL` | ISO UTC |
| `closed_at` | `TEXT` | NULL | `NULL` | ISO UTC |
| `failure_reason` | `TEXT` | NULL | `NULL` | Mã lý do có cấu trúc (`PRICE_MISMATCH`, `CUSTOMER_WITHDREW`, `OWNER_WITHDREW`, `LEGAL_ISSUE`, `FINANCING_FAILED`, `OTHER`); bắt buộc ở tầng service khi `CANCELLED`/`LOST` (`OD-11B-03`) |
| `failure_note` | `TEXT` | NULL | `NULL` | Ghi chú bổ sung chi tiết lý do thất bại/hủy (`OD-11B-03`) |
| `notes` | `TEXT` | NULL | `NULL` | — |
| `created_at` | `TEXT` | NOT NULL | ISO UTC | — |
| `updated_at` | `TEXT` | NOT NULL | ISO UTC | — |
| `deleted_at` | `TEXT` | NULL | `NULL` | Soft delete |

## 2. Bảng `property_viewings`
| Column | SQLite Type | Null | Default | Constraint / Index |
|---|---|---|---|---|
| `id` | `TEXT` | NOT NULL | UUID | `PRIMARY KEY` |
| `customer_id` | `TEXT` | NOT NULL | — | `REFERENCES customers(id) ON DELETE RESTRICT`, `INDEX idx_viewings_customer` |
| `property_id` | `TEXT` | NOT NULL | — | `REFERENCES properties(id) ON DELETE RESTRICT`, `INDEX idx_viewings_property` |
| `appointment_id` | `TEXT` | NULL | `NULL` | `REFERENCES viewing_appointments(id) ON DELETE SET NULL` |
| `deal_id` | `TEXT` | NULL | `NULL` | `REFERENCES deals(id) ON DELETE SET NULL`, `INDEX idx_viewings_deal` (`SD-11A-01`) |
| `viewed_at` | `TEXT` | NOT NULL | ISO UTC | `INDEX idx_viewings_viewed_at` |
| `guide_name` | `TEXT` | NULL | `NULL` | — |
| `outcome` | `TEXT` | NOT NULL | `'CONSIDERING'` | `CHECK (outcome IN ('INTERESTED','CONSIDERING','OFFERED','NOT_SUITABLE'))` — **không** có `NO_SHOW`/`CANCELLED` (`OD-11B-02`) |
| `interest_level` | `INTEGER` | NULL | `NULL` | `CHECK (interest_level IS NULL OR (interest_level BETWEEN 1 AND 5))` |
| `offered_price_vnd` | `INTEGER` | NULL | `NULL` | `CHECK (offered_price_vnd IS NULL OR offered_price_vnd >= 0)` |
| `customer_feedback` | `TEXT` | NULL | `NULL` | — |
| `rejection_reason` | `TEXT` | NULL | `NULL` | — |
| `next_action_note` | `TEXT` | NULL | `NULL` | — |
| `created_at` | `TEXT` | NOT NULL | ISO UTC | — |
| `updated_at` | `TEXT` | NOT NULL | ISO UTC | — |
| `deleted_at` | `TEXT` | NULL | `NULL` | Soft delete |

## 3. Bảng `deal_history` (Append-only Audit Trail)
- `id TEXT PRIMARY KEY`, `deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT`, `field_name TEXT NOT NULL`, `old_value TEXT`, `new_value TEXT`, `change_reason TEXT`, `changed_at TEXT NOT NULL`. Index: `idx_deal_history_deal_id (deal_id, changed_at DESC)`.

## 4. Migration & Referential Integrity Strategy
- Thêm hàm `applyDealAndViewingMigrations(client)` idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) trong `app/backend/src/core/db/migrate.ts` (không phá vỡ DB cũ).
- Dùng `ON DELETE RESTRICT` cho `property_id` và `customer_id` kết hợp cơ chế **soft-delete** hiện có của `properties` và `customers` để **tuyệt đối không làm mất lịch sử Viewing/Deal** khi người dùng xóa mềm BĐS hoặc Khách hàng.
- **Không tạo UNIQUE constraint** chặn nhiều Deal `ACTIVE` theo `property_id`, `primary_customer_id`, hoặc `(property_id, primary_customer_id)` (`OD-11B-05`).
- **Immutability (`OD-11B-06`):** `deals.property_id` và `deals.primary_customer_id` không được cập nhật sau khi tạo (kiểm soát cứng tại tầng service/API).
- **Concurrency (`OD-11B-08`):** Chưa thêm cột `version` (optimistic locking) trong MVP; toàn bộ thao tác tạo Deal + sinh mã `DEAL-*` + đọc lại `status` hiện tại trước khi transition + ghi `deal_history` đều bọc trong `withDbTransaction()`.

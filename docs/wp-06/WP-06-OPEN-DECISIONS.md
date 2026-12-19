# WP-06 — QUYẾT ĐỊNH & CHÍNH SÁCH KỸ THUẬT ĐÃ CHỐT

## 1. Quyết định nghiệp vụ (APPROVED)
- **`OD-06-01` — 4 KPI vận hành:** `activeProperties`, `activeCustomers`, `todayAppointments`, `overdueTasks` — **APPROVED**.
- **`OD-06-02` — Giới hạn 5 mục mỗi danh sách:** `upcomingAppointments`, `attentionTasks`, `recentInteractions` tối đa 5 mục kèm liên kết xem toàn bộ — **APPROVED**.

## 2. Chính sách kỹ thuật (LOCKED)
- **`TP-06-01` — Property Availability Summary:** Nhóm BĐS đang hoạt động (`deleted_at IS NULL`) theo `properties.availability_status` (`GROUP BY availability_status`).
- **`TP-06-02` — Recent Interactions Ordering:** Sắp xếp `customer_interactions` theo `created_at DESC, id ASC`, giới hạn 5 bản ghi.
- **`TP-06-03` — Attention Tasks Priority:** Lọc `status = 'OPEN'`, sắp xếp: quá hạn (`due_at IS NOT NULL AND due_at < now`) trước, sau đó đến hạn tăng dần (`due_at ASC`), `due_at IS NULL` cuối cùng, phụ `id ASC`, giới hạn 5 bản ghi.
- **`TP-06-04` — Partial Failure Isolation:** Endpoint `GET /api/v1/dashboard/summary` thực thi từng khối trong `try/catch` độc lập và trả về `sectionErrors` nếu có lỗi cục bộ, đảm bảo lỗi 1 khối không làm trắng toàn trang.

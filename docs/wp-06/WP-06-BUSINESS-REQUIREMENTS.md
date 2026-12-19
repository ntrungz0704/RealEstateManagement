# WP-06 — YÊU CẦU NGHIỆP VỤ & ĐỊNH NGHĨA KPI

## 1. Job-to-be-Done (JTBD)
Khi bắt đầu ngày làm việc, người dùng mở `/` để nắm ngay:
1. Hôm nay có những lịch hẹn xem nhà nào (`SCHEDULED`)?
2. Có công việc nào đang quá hạn hoặc đến hạn hôm nay (`OPEN`)?
3. Kho BĐS và tệp khách hàng hiện tại đang ở trạng thái nào?
4. Đi thẳng tới bản ghi cần xử lý chỉ với 1 lần nhấp chuột.

## 2. Định nghĩa KPI chuẩn (loại bỏ KPI giả)
| Metric ID | Tên hiển thị | Công thức | Bảng nguồn | Loại trừ |
|---|---|---|---|---|
| `KPI-PROP-ACTIVE` | BĐS đang quản lý | `COUNT(*)` | `properties` | `deleted_at IS NOT NULL` |
| `KPI-CUST-ACTIVE` | Khách hàng đang theo dõi | `COUNT(*)` | `customers` | `deleted_at IS NOT NULL` |
| `KPI-APPT-TODAY` | Lịch hẹn hôm nay | `COUNT(*) WHERE status = 'SCHEDULED' AND scheduled_at` trong ngày hiện tại (`Asia/Ho_Chi_Minh`) | `viewing_appointments` | `CANCELLED`, `COMPLETED`, `NO_SHOW` |
| `KPI-TASK-OVERDUE` | Việc quá hạn | `COUNT(*) WHERE status = 'OPEN' AND due_at IS NOT NULL AND due_at < now` | `crm_tasks` | `DONE` |

## 3. Quy tắc ngày giờ
- Lưu trữ ISO-8601 UTC trong SQLite; hiển thị và tính ranh giới ngày "Hôm nay" theo múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`).

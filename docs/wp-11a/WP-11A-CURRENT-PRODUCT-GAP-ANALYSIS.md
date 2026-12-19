# WP-11A — CURRENT PRODUCT GAP ANALYSIS

## 1. Tổng quan trạng thái hệ thống hiện tại (Baseline `main` @ `8b07d67bae1a414066671bb61b4a206fef41c59f` — sau WP-10B)

| Miền nghiệp vụ | Đã có trong hệ thống | Khoảng trống (Gap) cho Broker OS |
|---|---|---|
| **Nguồn hàng (Property & Source)** | `properties`, `property_locations`, `property_features`, `property_media`, `property_verifications` (6 nhóm), `property_history`, `property_sources`, `source_records`, Import Wizard + TQ-01 Duplicate. | Chưa có lịch sử giá chào chuyên biệt (mới có `property_history` chung), chưa theo dõi `last_contacted_at` với đầu chủ/người cung cấp, chưa có bộ lọc "cần xác minh lại theo thời gian". |
| **Khách hàng & Nhu cầu (Customer)** | `customers` (hồ sơ + 7 giai đoạn pipeline + 1 bộ tiêu chí `budgetMin/Max`, `preferredPropertyType/Area/Location`), `customer_property_links`. | Mỗi khách chỉ lưu được **1 nhu cầu** ngay trên bảng `customers`; chưa tách `customer_requirements` (1 khách nhiều nhu cầu, lịch sử thay đổi nhu cầu, mặt tiền/số tầng/mục đích/thời gian giao dịch). |
| **Lịch hẹn & Dẫn khách (Follow-up)** | `customer_interactions`, `viewing_appointments` (gắn 1 customer + 1 optional property), `crm_tasks`. | Chưa tách rõ **Appointment** (lịch hẹn) với **Property Viewing** (biên bản/kết quả đi xem từng căn BĐS, giá khách đề xuất, mức độ quan tâm, lý do từ chối, 1 lịch hẹn xem nhiều căn). |
| **Giao dịch (Deal/Transaction)** | **Chưa có.** Chỉ có `pipeline_stage` trên Customer và `availability_status` trên Property. | Thiếu thực thể `deals` độc lập để theo dõi thương lượng, đặt cọc, công chứng, hoàn tất/hủy sau cọc, giá chào vs giá chốt. |
| **Hoa hồng (Commission)** | **Chưa có.** Mới có trường text `custom:commission_info` (trích thưởng) từ nguồn hàng. | Thiếu thỏa thuận hoa hồng (`commission_agreements`), tách biệt Dự kiến / Đủ điều kiện / Phải thu / Đã nhận nhiều đợt (`commission_receipts`), chia hoa hồng. |
| **Thu chi & Dòng tiền (Cashflow)** | **Chưa có.** | Thiếu `financial_transactions` (inflow/outflow), danh mục chi phí môi giới, gắn chi phí theo Deal/Property, tính Net Cashflow thực tế. |
| **Dashboard & KPI** | 4 KPI vận hành (Tổng BĐS, Khách đang chăm sóc, Lịch hẹn hôm nay, Công việc quá hạn) + 3 block danh sách 5 mục. | Chưa có KPI Deal, Hoa hồng (Dự kiến / Đã nhận / Phải thu), Chi phí và Net Cashflow theo kỳ. |
| **An toàn dữ liệu** | WP-03 Backup/Restore Engine + WP-09 Settings UI (`/settings`), Windows multi-process recovery. | Cần đảm bảo mọi bảng mới (WP-11+) tự động nằm trong SQLite backup/restore lifecycle. |

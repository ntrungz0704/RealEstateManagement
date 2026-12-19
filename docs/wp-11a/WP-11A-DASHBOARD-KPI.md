# WP-11A — DASHBOARD & BUSINESS ANALYTICS KPI

## 1. Nguyên tắc KPI
- **Không gộp các chỉ số tài chính thành một con số "Doanh thu" mơ hồ.** Luôn tách bạch Dự kiến / Đủ điều kiện / Thực nhận / Phải thu / Chi phí / Dòng tiền ròng.
- **Không hiển thị KPI khi chưa có module dữ liệu tương ứng** (tránh hiển thị số `0` giả tạo trước khi WP-11B/11C được implement).
- **Guardrail cho KPI chưa đủ định nghĩa (`SD-11A-04`):** Các KPI chưa có công thức và quy tắc chính thức (bao gồm `Earned Commission KPI`, `Deal Conversion`, `Viewing Conversion`, `Pipeline Value`) **tuyệt đối không được tự ý triển khai bằng công thức giả định**; chỉ được bổ sung sau khi có đặc tả chính thức và Project Owner phê duyệt.

## 2. Danh mục KPI đề xuất theo 5 nhóm

| Nhóm | KPI | Công thức / Định nghĩa | Nguồn dữ liệu | Chu kỳ | Edge cases |
|---|---|---|---|---|---|
| **Inventory** | Nguồn hàng đang hoạt động | `COUNT(properties)` với `availability_status IN ('FOR_SALE','FOR_RENT')` & `deleted_at IS NULL` | `properties` | Hiện tại | Loại trừ soft-deleted |
| **Inventory** | Nguồn cần xác minh | `COUNT(properties)` với `verification_status IN ('UNVERIFIED','NEEDS_REVERIFICATION')` | `properties` | Hiện tại | Không đếm BĐS đã bán/tạm ngưng |
| **Customer** | Khách cần follow-up | `COUNT(crm_tasks)` quá hạn + `COUNT(viewing_appointments)` hôm nay | `crm_tasks`, `viewing_appointments` | Ngày hiện tại (local) | Đã có ở WP-06 |
| **Activity** | Lượt dẫn khách trong kỳ | `COUNT(property_viewings)` trong tháng/quý | `property_viewings` | Tháng / Quý | Loại trừ `NO_SHOW` hoặc tách riêng |
| **Deal** | Deal đang thương lượng / Đã cọc | `COUNT(deals)` theo `status IN ('NEGOTIATING','DEPOSIT','CONTRACTED')` | `deals` | Hiện tại | Không đếm `CANCELLED`/`LOST` |
| **Deal** | Deal hoàn tất trong kỳ | `COUNT(deals)` với `status = 'COMPLETED'` theo `completed_at` | `deals` | Tháng / Quý | Tính theo ngày hoàn tất |
| **Financial** | Hoa hồng dự kiến (Pipeline) | `SUM(net_expected_vnd)` của Deal đang mở (`NEGOTIATING`/`DEPOSIT`/`CONTRACTED`) | `commission_agreements` | Hiện tại | Không cộng Deal đã `CANCELLED`/`LOST` |
| **Financial** | Hoa hồng đã thực nhận | `SUM(commission_receipts.amount_vnd)` theo `received_date` | `commission_receipts` | Tháng / Quý | Chỉ tính tiền thực nhận |
| **Financial** | Hoa hồng còn phải thu | `SUM(net_expected_vnd + adjustment_vnd - received_vnd)` với `status IN ('EARNED','PARTIAL')` | `commission_agreements` + `commission_receipts` | Hiện tại | Bỏ qua khoản `<= 0` |
| **Financial** | Chi phí hoạt động | `SUM(financial_transactions.amount_vnd)` với `direction = 'OUTFLOW'` | `financial_transactions` | Tháng / Quý | Theo `transaction_date` |
| **Financial** | Dòng tiền ròng (Net Cashflow) | `SUM(INFLOW) - SUM(OUTFLOW)` | `financial_transactions` | Tháng / Quý | Có thể âm (đầu tư trước, thu sau) |

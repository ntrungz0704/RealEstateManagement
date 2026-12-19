# WP-11A — PRODUCT ROADMAP (MVP vs POST-MVP)

## 1. Phân loại ưu tiên

### MVP Critical (Cốt lõi để khép kín vòng đời môi giới cá nhân)
1. **WP-10B (Hoàn tất hiện tại):** Thiên Khôi CSV Import Wizard + Chunked Transactions + Idempotency.
2. **WP-11B — Property Viewing & Deal Lifecycle:**
   - Tách `property_viewings` (kết quả dẫn khách xem nhà) liên kết `viewing_appointments`.
   - Xây dựng module `deals` (thương lượng → đặt cọc → hợp đồng → hoàn tất/hủy) tách biệt khỏi `Property.availabilityStatus`.
3. **WP-11C — Commission & Personal Cashflow:**
   - `commission_agreements` + `commission_receipts` (nhận nhiều đợt, chia hoa hồng).
   - `financial_transactions` (inflow/outflow, chi phí môi giới, Net Cashflow).
   - Nâng cấp Dashboard (`/`) bổ sung KPI Deal & Tài chính thực tế.

### MVP Important (Tối ưu hiệu suất vận hành hằng ngày)
4. **WP-11D — Structured Customer Requirements & Matching:**
   - Tách `customer_requirements` (1 khách nhiều nhu cầu) + gợi ý ghép BĐS phù hợp từ Kho BĐS.
5. **WP-08 — Collection / Web Crawler:** Tự động hóa thu thập nguồn hàng theo đặc tả WP-08A.

### Post-MVP (Nâng cao)
- Báo cáo phân tích chuyên sâu theo quý/năm, xuất báo cáo PDF/Excel tài chính cá nhân.
- Lịch sử biến động giá chào chi tiết (`property_price_history`) & nhắc tự động xác minh lại nguồn hàng định kỳ.
- Lịch tổng hợp dạng Calendar View (Tuần/Tháng) cho Appointments & Expected Payment Dates.

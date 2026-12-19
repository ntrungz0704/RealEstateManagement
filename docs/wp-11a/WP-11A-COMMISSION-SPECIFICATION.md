# WP-11A — COMMISSION SPECIFICATION

## 1. Nguyên tắc thiết kế
Không mặc định mọi hoa hồng đều tính theo 1 công thức cố định và **tuyệt đối không** tính hoa hồng thực nhận dựa trên `Deal.status === COMPLETED`.

## 2. Các hình thức tính hoa hồng (Commission Basis)
1. `PERCENTAGE`: Theo % giá trị giao dịch (`Math.round((agreed_price_vnd * rate_bps) / 10000)` — dùng basis points & làm tròn half-up về số nguyên VND để tránh lỗi floating-point).
2. `FIXED`: Số tiền cố định (VND).
3. `NEGOTIATED`: Theo thỏa thuận riêng (nhập trực tiếp `expected_amount_vnd` + ghi chú điều kiện).
4. **Chia hoa hồng (Split — `OD-11A-03`, `SD-11A-03`):** Ghi nhận `gross_amount_vnd`, `split_out_vnd` (phần chia đầu chủ/cộng tác viên/sàn), và `net_expected_amount_vnd` (phần môi giới cá nhân thực sự được hưởng). Chưa triển khai bảng `commission_participants` trong MVP.

## 3. Phân biệt 7 khái niệm hoa hồng
- **Commission Agreement (`commission_agreements`):** Thỏa thuận hoa hồng gắn với `deal_id`.
- **Expected Commission:** Hoa hồng dự kiến theo thỏa thuận (`net_expected_amount_vnd`).
- **Earned Commission:** Hoa hồng đã đủ điều kiện hưởng (ví dụ: sau đặt cọc hoặc sau công chứng tùy thỏa thuận; `earned_at` được xác nhận).
- **Receivable Commission:** Khoản đã đến hạn thu nhưng chưa nhận tiền (`expected_payment_date <= today` và `outstanding > 0`).
- **Received Commission:** Tổng tiền thực tế đã nhận qua các lần thu (`SUM(commission_receipts.amount_vnd)`).
- **Outstanding Commission:** Còn phải thu (`net_expected_amount_vnd + adjustments - received_amount_vnd`).
- **Commission Adjustment:** Điều chỉnh tăng/giảm (thưởng nóng, giảm trừ chi phí công chứng, hủy cọc mất/giảm hoa hồng) lưu dạng append-only hoặc trường điều chỉnh có lý do.

## 4. Thu hoa hồng nhiều đợt (`commission_receipts`)
- Mỗi lần nhận tiền tạo 1 bản ghi `commission_receipts` (`agreement_id`, `received_date`, `amount_vnd`, `payment_method`, `reference_no`, `notes`).
- Tự động đồng bộ tạo 1 dòng `INFLOW` (category `COMMISSION`) trong `financial_transactions` trong cùng 1 transaction để đảm bảo **single source of truth** cho dòng tiền.

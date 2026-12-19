# 09 — COMMISSION & FINANCIAL INTEGRATION GUARDRAILS (WP-11C HANDOFF)

> **Phạm vi:** WP-11B **không** triển khai bảng hay logic tài chính; tài liệu này khóa các guardrails để đảm bảo `deals` của WP-11B tích hợp an toàn tuyệt đối với WP-11C.

## 1. Guardrail 1 — Commission Rounding & Safe Integer Bounds
Công thức hoa hồng theo phần trăm (`PERCENTAGE`, dùng ở WP-11C):
```ts
const grossExpectedVnd = Math.round((agreedPriceVnd * rateBps) / 10000);
```
**Điều kiện đầu vào bắt buộc kiểm tra:**
- `agreedPriceVnd`: số nguyên (`Number.isSafeInteger`), `>= 0`.
- `rateBps`: số nguyên (`Number.isSafeInteger`), `0 <= rateBps <= 10000` (0% đến 100%).
- **Giới hạn JavaScript Safe Integer (`Number.MAX_SAFE_INTEGER = 9,007,199,254,740,991`):**
  - Vì `agreedPriceVnd * rateBps` nhân trước khi chia `10000`, cần ràng buộc `agreedPriceVnd <= 900_000_000_000_000` (900 nghìn tỷ VND) để `agreedPriceVnd * 10000` **không bao giờ vượt `MAX_SAFE_INTEGER`** (hoặc dùng `BigInt` nội bộ cho phép nhân rồi chuyển về `Number`).
- **Biên làm tròn (Boundary cases bắt buộc có test ở WP-11C):**
  - Làm tròn xuống (`.4999` → floor), làm tròn lên (`.5001` → ceil), và đúng ngưỡng giữa (`.5` → half-up bằng `Math.round` với số dương).

## 2. Guardrail 2 — Chống Double-Counting giữa `commission_receipts` và `financial_transactions`
- Mỗi bản ghi `commission_receipts` khi tạo ở WP-11C sẽ đồng bộ tạo đúng **1** dòng `INFLOW` (category `COMMISSION`) trong `financial_transactions` trong cùng 1 `withDbTransaction()`.
- **Cơ chế chống ghi trùng (Idempotency):**
  - Thêm `UNIQUE INDEX idx_fin_tx_unique_commission_receipt ON financial_transactions(commission_receipt_id) WHERE commission_receipt_id IS NOT NULL AND deleted_at IS NULL`.
  - Khi soft-delete một `commission_receipt`, bắt buộc soft-delete đồng bộ dòng `financial_transactions` tương ứng trong cùng transaction.
  - **Bảo toàn khi Reopen Deal (`OD-11B-04`):** Reopen một Deal từ `LOST`/`CANCELLED` về `NEGOTIATING` **tuyệt đối không** tự động đảo ngược, xóa, sửa, hoặc tạo trùng các `commission_receipts` / `financial_transactions` đã phát sinh trước đó.

## 3. Guardrail 3 — Deposit & Property-Deal Consistency (`OD-11A-04`, `OD-11A-05`)
- `deals.deposit_amount_vnd` chỉ là thông tin tham chiếu, **không** tạo `financial_transactions`.
- Khi WP-11C tạo `financial_transactions` có cả `deal_id` và `property_id`, bắt buộc kiểm tra `deal.property_id === financial_transaction.property_id`.

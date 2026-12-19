# WP-11A — BROKER WORKFLOW (END-TO-END)

## 1. Luồng nghiệp vụ mục tiêu
```
PROPERTY SOURCING → PROPERTY MANAGEMENT → CUSTOMER MANAGEMENT → CUSTOMER REQUIREMENT
  → PROPERTY MATCHING → APPOINTMENT → PROPERTY VIEWING → NEGOTIATION
  → DEAL → COMMISSION → PAYMENT (RECEIPT) → EXPENSE → CASHFLOW
```

## 2. Nguyên tắc linh hoạt (Non-Linear Real-World Support)
Hệ thống **không ép buộc** mọi giao dịch đi tuần tự qua toàn bộ các bước:
- **Khách chưa đi xem:** Vẫn có thể tư vấn, lưu nhu cầu, gửi Shortlist, hoặc tạo Deal trực tiếp nếu khách chốt nhanh.
- **Nhiều-nhiều (N:M):** 1 khách xem nhiều BĐS; 1 BĐS giới thiệu cho nhiều khách; 1 khách có nhiều nhu cầu (ví dụ: vừa mua nhà ở, vừa tìm đất đầu tư); 1 khách xem lại cùng 1 BĐS nhiều lần.
- **Giao dịch thất bại / Hủy sau đặt cọc:** Deal có thể chuyển sang `LOST` hoặc `CANCELLED` ở bất kỳ bước nào (kể cả sau `DEPOSIT`), ghi nhận lý do thất bại mà không xóa lịch sử.
- **Hoa hồng & Dòng tiền độc lập thời điểm:**
  - Hoa hồng có thể **chưa đến hạn**, **đã đến hạn nhưng chưa nhận (receivable)**, hoặc **nhận nhiều đợt (partial receipts)**.
  - **Chi phí (Outflow)** thường phát sinh *trước* khi có doanh thu (quảng cáo, đi lại, dẫn khách, xác minh nguồn hàng) và có thể gắn với 1 Property, 1 Deal, hoặc chi phí chung.

## 3. Phân tách ranh giới Domain (Tránh trùng lặp model)
- **Property:** Tài sản thực tế trong kho (có thể có nhiều `SourceRecord` từ nhiều `PropertySource`).
- **Source & SourceRecord:** Kênh cung cấp và bản ghi nguồn gốc (provenance, không ghi đè Property đang chỉnh sửa).
- **Owner/Manager contact:** Người quản lý/đầu chủ nguồn hàng (khác với Customer đi mua/thuê).
- **Customer:** Khách mua/thuê; sở hữu 1..N `CustomerRequirement` và 0..N `Deal`.
- **Deal:** Thương vụ cụ thể giữa Customer(s) và 1 Property; tách biệt hoàn toàn với `Property.availabilityStatus` (Property không tự đổi thành `TRANSACTED` chỉ vì có khách đang thương lượng).

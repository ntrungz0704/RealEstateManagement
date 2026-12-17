# LOW-FIDELITY WIREFRAME — `CRM-001` (Customer List) & `CRM-002` (Customer Detail)

> **Loại:** Low-fidelity Wireframe (Chưa thiết kế màu sắc / High-fidelity UI)  
> **Màn hình:** `CRM-001` (Danh sách Khách hàng) và `CRM-002` (Chi tiết Khách hàng: Nhu cầu, Property Matching, Recommendation History, Interaction History)

## 1. `CRM-001` — Danh sách Khách hàng

```text
+---------------------------------------------------------------------------------------------------+
| Breadcrumb: Khách hàng                                                                            |
|---------------------------------------------------------------------------------------------------|
| KHÁCH HÀNG (28)                                            [↑ Import Excel/CSV] [+ Thêm khách]    |
|                                                                                                   |
| [ 🔍 Tìm theo tên, số điện thoại... ]  Lọc: [Pipeline Stage v]  [Nguồn khách v]                   |
|---------------------------------------------------------------------------------------------------|
| Tên khách hàng   | SĐT         | Pipeline            | Tóm tắt nhu cầu          | Tương tác cuối  |
|------------------|-------------|---------------------|--------------------------|-----------------|
| Nguyễn Văn Minh  | 0909xxxxxx  | [Property Suggested]| Mua Nhà phố Q7, 6–8 tỷ   | 15/12 (Gọi điện)|
| Trần Thị Lan     | 0912xxxxxx  | [Viewing Scheduled] | Mua Căn hộ Q2, 4–5 tỷ    | 16/12 (Zalo)    |
+---------------------------------------------------------------------------------------------------+
```

## 2. `CRM-002` — Chi tiết Khách hàng (Tab: Property Matching & Match Explanation)

```text
+---------------------------------------------------------------------------------------------------+
| [← Quay lại]  Breadcrumb: Khách hàng / Nguyễn Văn Minh                                            |
|---------------------------------------------------------------------------------------------------|
| Nguyễn Văn Minh — 0909xxxxxx                                                                      |
| Pipeline: [Property Suggested v]   Nguồn: Facebook       [+ Ghi nhận tương tác] [✉ Giới thiệu BĐS]|
|---------------------------------------------------------------------------------------------------|
| CỘT TRÁI (Hồ sơ & Nhu cầu - 30%)       | CỘT PHẢI (4 Tabs ngữ cảnh - 70%)                         |
|                                        |                                                          |
| NHU CẦU ĐANG HOẠT ĐỘNG [Sửa]           | [Hồ sơ & Nhu cầu] [*BĐS phù hợp (4)*] [Đã giới thiệu (2)] [Tương tác] |
| • Giao dịch: Mua (SALE)                  |----------------------------------------------------------|
| • Loại hình: Nhà phố                   | Bộ lọc: [x] Chỉ hiện Đã xác minh  [ ] Ẩn đã giới thiệu   |
| • Khu vực: Quận 7                      |                                                          |
| • Ngân sách: 6 – 8 tỷ VND              | === PHÙ HỢP TRONG NGÂN SÁCH (Normal Match) ===           |
| • Diện tích: 60 – 90 m²                | +------------------------------------------------------+ |
| • Ghi chú: Hẻm xe hơi                  | | BDS-0102 — Nhà phố KDC Tân Quy, Q7  [Normal Match]   | |
|                                        | | 7.8 tỷ • 80 m² • [✓ Đã xác minh] • [Đang bán]        | |
| LIÊN HỆ                                | | Điều kiện khớp:                                      | |
| • SĐT: 0909xxxxxx                      | | ✅ Giao dịch: Bán  ✅ Loại hình: Nhà phố              | |
| • Email: minh@...                      | | ✅ Khu vực: Quận 7 ✅ Diện tích: 80 m² (60–90 m²)    | |
|                                        | | ✅ Giá: 7.8 tỷ (trong ngân sách 6–8 tỷ)              | |
|                                        | | [★ Shortlist]  [⇄ So sánh]  [✉ Giới thiệu cho khách] | |
|                                        | +------------------------------------------------------+ |
|                                        |                                                          |
|                                        | === GẦN KHỚP — VƯỢT NGÂN SÁCH 10–20% (Near Match) ===    |
|                                        | +------------------------------------------------------+ |
|                                        | | BDS-0115 — Nhà phố Phú Mỹ Hưng, Q7  [Near Match +5%] | |
|                                        | | 8.4 tỷ • 82 m² • [Đã giới thiệu ngày 14/12]          | |
|                                        | | ⚠️ Giá: 8.4 tỷ — vượt tối đa 8 tỷ là +400 triệu (+5%)| |
|                                        | | ✅ Giao dịch, Loại hình, Khu vực, Diện tích: Khớp    | |
|                                        | +------------------------------------------------------+ |
+---------------------------------------------------------------------------------------------------+
```

## 3. `CRM-002` — Tab: BĐS đã giới thiệu (Recommendation History)

```text
+---------------------------------------------------------------------------------------------------+
| [Hồ sơ & Nhu cầu] [BĐS phù hợp (4)] [*BĐS đã giới thiệu (2)*] [Lịch sử tương tác (5)]             |
|---------------------------------------------------------------------------------------------------|
| +-----------------------------------------------------------------------------------------------+ |
| | Mã BĐS   | Tiêu đề & Giá          | Ngày gửi | Trạng thái phản hồi  | Ghi chú phản hồi        | |
| |----------|------------------------|----------|----------------------|-------------------------| |
| | BDS-0115 | Nhà phố PMH (8.4 tỷ)   | 14/12    | [Đã xem nhà       v] | Thích vị trí, hơi quá giá| |
| | BDS-0088 | Nhà phố Tân Phong (7 tỷ)| 12/12   | [Từ chối          v] | Hẻm nhỏ, không có chỗ đỗ | |
| +-----------------------------------------------------------------------------------------------+ |
+---------------------------------------------------------------------------------------------------+
```

# LOW-FIDELITY WIREFRAME — `PROP-001` (Property List) & `PROP-003` (Create/Edit Drawer)

> **Loại:** Low-fidelity Wireframe (Chưa thiết kế màu sắc / High-fidelity UI)  
> **Màn hình:** `PROP-001` (Danh sách & Tìm kiếm BĐS) và `PROP-003` (Drawer Tạo/Sửa BĐS)

## 1. `PROP-001` — Danh sách & Tìm kiếm BĐS

```text
+---------------------------------------------------------------------------------------------------+
| [SIDEBAR] | Breadcrumb: Kho BĐS                                           | [Ctrl+K] [+ Tạo mới] [🔔] |
|           |---------------------------------------------------------------------------------------|
|           | KHO BẤT ĐỘNG SẢN (142)                          [↑ Import Excel/CSV]  [+ Thêm BĐS]    |
|           |                                                                                       |
|           | [ 🔍 Tìm kiếm tự nhiên: "nhà phố quận 7 dưới 8 tỷ đã xác minh"             ] [Tìm]   |
|           |                                                                                       |
|           | Bộ lọc: [Giao dịch v] [Khu vực v] [Khoảng giá v] [Diện tích v] [Xác minh v] [Nguồn v] |
|           | Đang lọc: [Loại: Nhà phố ×] [Quận 7 ×] [Giá <= 8 tỷ ×] [Đã xác minh ×]   [Xóa tất cả] |
|           |                                                                                       |
|           | (Khi chọn >= 1 dòng): [Đã chọn 2 BĐS]  [★ Thêm Shortlist]  [⇄ So sánh (2)] [Đổi TT]   |
|           |---------------------------------------------------------------------------------------|
|           | [ ] | Mã       | Tiêu đề & Địa chỉ           | Giá (VND)   | DT    | Xác minh | TT    |
|           |-----|----------|-----------------------------|-------------|-------|----------|-------|
|           | [x] | BDS-0102 | Nhà phố KDC Tân Quy, Q7     | 7.800.000.000| 80m²  | [✓ Đủ]  | Sẵn   |
|           |     |          | Nguồn: Môi giới A (★4)      | 97.5 tr/m²  |       |          | [★][→]|
|           |-----|----------|-----------------------------|-------------|-------|----------|-------|
|           | [x] | BDS-0098 | Nhà hẻm xe hơi Huỳnh Tấn P. | 7.500.000.000| 75m²  | [◐ 2/4] | Sẵn   |
|           |     |          | Nguồn: Crawler Web X        | 100 tr/m²   |       |          | [★][→]|
|           |---------------------------------------------------------------------------------------|
|           | Hiển thị 1–20 / 24 kết quả                                      [< Trước] [1] [2] [Sau >] |
+---------------------------------------------------------------------------------------------------+
```

## 2. `PROP-003` — Drawer Tạo / Chỉnh sửa BĐS (Mở từ bên phải)

```text
                                                +---------------------------------------------------+
                                                | THÊM BẤT ĐỘNG SẢN MỚI                         [×] |
                                                |---------------------------------------------------|
                                                | [!] (Nếu nghi ngờ trùng): Phát hiện 1 BĐS tương tự|
                                                |     [Xem so sánh]                                 |
                                                |                                                   |
                                                | 1. THÔNG TIN CƠ BẢN                               |
                                                | Tiêu đề *       [_______________________________] |
                                                | Giao dịch *     (•) Bán   ( ) Cho thuê            |
                                                | Loại hình *     [Nhà phố v]  Trạng thái [Sẵn sàng]|
                                                | Nguồn hàng      [Chọn Source Profile v] [+ Tạo]   |
                                                |                                                   |
                                                | 2. VỊ TRÍ                                         |
                                                | Tỉnh/TP [TP.HCM v]  Quận/Huyện [Quận 7 v]         |
                                                | Địa chỉ chi tiết [______________________________] |
                                                |                                                   |
                                                | 3. GIÁ & DIỆN TÍCH                                |
                                                | Giá (VND) [7,800,000,000]  Diện tích (m²) [80   ] |
                                                | (Đơn giá tạm tính: 97.5 triệu/m²)                 |
                                                |                                                   |
                                                | 4. TRƯỜNG TÙY CHỈNH (Custom Fields)               |
                                                | Hướng nhà [Đông Nam]   Số tầng [3]                |
                                                |                                                   |
                                                | 5. GHI CHÚ (Notes)                                |
                                                | [_______________________________________________] |
                                                |---------------------------------------------------|
                                                |                           [Hủy]   [Lưu hồ sơ BĐS] |
                                                +---------------------------------------------------+
```

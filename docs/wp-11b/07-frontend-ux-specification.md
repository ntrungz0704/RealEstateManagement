# 07 — FRONTEND UX/UI SPECIFICATION

## 1. Nguyên tắc nhất quán với UI hiện tại
- Tái sử dụng hoàn toàn Design System hiện có (Tailwind + Radix/shadcn + TanStack Table + TanStack Query).
- **Full-page detail & form:** Tạo/sửa Deal và xem chi tiết Deal mở trang riêng (`/deals/new`, `/deals/:id`) có nút Quay lại (tuân thủ chuẩn UX đã chốt ở WP-09).
- **Không nhập liệu trùng:** Cho phép bấm nút "Ghi nhận lượt xem" ngay từ trang chi tiết Khách hàng, BĐS, hoặc Lịch hẹn; và nút "Tạo giao dịch (Deal)" ngay từ một lượt xem có kết quả `INTERESTED`/`OFFERED`.

## 2. Màn hình & Luồng người dùng
1. **Trang Danh sách Giao dịch (`/deals`):**
   - Bộ lọc theo trạng thái (`NEGOTIATING`, `DEPOSIT`, `CONTRACTED`, `COMPLETED`, `CANCELLED`, `LOST`), loại giao dịch, tìm kiếm theo mã `DEAL-*`/tên khách/tiêu đề BĐS.
   - Bảng hiển thị: Mã Deal, BĐS (link), Khách hàng chính (link), Trạng thái (badge), Giá chào / Giá chốt, Tiền cọc tham chiếu, Ngày cập nhật.
   - Empty state rõ ràng kèm nút "Tạo giao dịch đầu tiên"; Loading skeleton; Error state có nút Thử lại.
2. **Trang Chi tiết Giao dịch (`/deals/:id`):**
   - Header: Mã `DEAL-*`, trạng thái hiện tại, thanh chuyển trạng thái nhanh (chỉ hiển thị các trạng thái đích hợp lệ; bắt buộc nhập lý do khi chọn `CANCELLED`/`LOST`).
   - Gợi ý nhẹ (banner thông tin, **không tự động đổi**) cập nhật trạng thái BĐS khi Deal đạt `DEPOSIT` hoặc `COMPLETED`.
   - 3 khu vực: (a) Thông tin thương lượng & Đặt cọc tham chiếu, (b) Danh sách Lượt xem (`property_viewings`) liên kết Deal, (c) Lịch sử thay đổi (`deal_history`).
3. **Tích hợp Property Viewing trong Khách hàng (`/customers/:id`) & BĐS (`/properties/:id`):**
   - Tab/Block "Lịch sử dẫn khách xem nhà" hiển thị danh sách `property_viewings` (ngày xem, kết quả, mức độ quan tâm 1–5 sao, giá khách trả, phản hồi, link tới Deal nếu có).
   - Nút "Ghi nhận buổi xem mới" điền sẵn `customerId` hoặc `propertyId` tương ứng.
4. **Responsive:** Desktop-first (bảng đầy đủ cột), tablet/mobile thu gọn cột phụ và chuyển thanh bộ lọc sang hàng dọc.

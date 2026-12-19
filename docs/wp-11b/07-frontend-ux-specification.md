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
   - Header: Mã `DEAL-*`, trạng thái hiện tại, thanh chuyển trạng thái nhanh (chỉ hiển thị trạng thái đích hợp lệ; bắt buộc chọn `failure_reason` + tùy chọn `failure_note` khi chọn `CANCELLED`/`LOST`; bắt buộc nhập `reopen_reason` khi Reopen từ `LOST`/`CANCELLED`; ẩn Reopen khi `COMPLETED` — `OD-11B-03`, `OD-11B-04`).
   - **Cảnh báo không chặn (`OD-11B-05`):** Hiển thị banner cảnh báo (warning) khi Property, Customer, hoặc cặp `(Property, Customer)` có nhiều Deal `ACTIVE` — không khóa nút tạo/tiếp tục Deal.
   - **Gợi ý cập nhật BĐS (`OD-11B-07`):** Khi Deal đạt `DEPOSIT` hoặc `COMPLETED`, hiển thị banner gợi ý hành động riêng (có hộp thoại xác nhận riêng), **không** tự động đổi trạng thái BĐS.
   - **Chống double-submit (`OD-11B-08`):** Khóa nút submit trong lúc request đang pending (`isPending`) trên mọi form tạo Deal/Viewing và chuyển trạng thái.
   - 3 khu vực: (a) Thông tin thương lượng & Đặt cọc tham chiếu (`property` & `primary_customer` chỉ đọc — immutable, `OD-11B-06`), (b) Danh sách Lượt xem (`property_viewings`) liên kết Deal, (c) Lịch sử thay đổi (`deal_history`).
3. **Tích hợp Property Viewing trong Khách hàng (`/customers/:id`) & BĐS (`/properties/:id`):**
   - Phân tách rõ trên UI: **Lịch hẹn xem nhà (`viewing_appointments`)** dùng để lên lịch, hủy (`CANCELLED`) hoặc đánh dấu khách không đến (`NO_SHOW`); **Lịch sử đã đi xem (`property_viewings`)** chỉ ghi nhận lượt xem thực tế đã diễn ra (`INTERESTED`, `CONSIDERING`, `OFFERED`, `NOT_SUITABLE` — `OD-11B-02`).
   - Nút "Ghi nhận buổi xem mới" hỗ trợ tạo trực tiếp không cần lịch hẹn trước (`OD-11B-01`) hoặc từ 1 lịch hẹn sẵn có.
4. **Responsive:** Desktop-first (bảng đầy đủ cột), tablet/mobile thu gọn cột phụ và chuyển thanh bộ lọc sang hàng dọc.

# 12 — RISK REGISTER

| Risk ID | Mô tả rủi ro | Mức độ | Phương án giảm thiểu |
|---|---|---|---|
| `RSK-11B-01` | Nhầm lẫn UX giữa `viewing_appointments` (Lịch hẹn) và `property_viewings` (Kết quả đi xem) | **High** | Tách rõ nhãn tiếng Việt ("Lịch hẹn xem nhà" vs "Biên bản / Lượt đã xem") và hỗ trợ chuyển đổi 1 chạm từ Appointment sang Viewing. |
| `RSK-11B-02` | Tự động đổi `Property.availability_status` làm sai trạng thái kho hàng khi có nhiều khách cùng thương lượng | **High** | Giữ độc lập 2 trạng thái (`BR-11B-05`); chỉ gợi ý người dùng tự xác nhận cập nhật. |
| `RSK-11B-03` | Xóa mềm Property hoặc Customer làm hỏng màn hình chi tiết Deal/Viewing cũ | **Medium** | Dùng `ON DELETE RESTRICT` + hiển thị badge "(Đã lưu trữ)" cho Property/Customer đã soft-delete trên Deal/Viewing lịch sử. |
| `RSK-11B-04` | Lệch liên kết giữa `property_viewings.deal_id` với `property_id`/`customer_id` | **Medium** | Bắt buộc kiểm tra `deal.property_id === viewing.property_id` và `deal.primary_customer_id === viewing.customer_id` ở tầng service (`BR-11B-07`). |
| `RSK-11B-05` | Stale data khi mở cùng 1 Deal trên nhiều tab trình duyệt & giới hạn API idempotency khi client retry sau timeout (`OD-11B-08`) | **Medium** | Backend luôn đọc lại `status` hiện tại bên trong `withDbTransaction` trước mỗi transition (`409` nếu stale); UI khóa nút submit chống double-submit. **Limitation đã ghi nhận:** việc khóa nút trên UI không đảm bảo tuyệt đối API idempotency trong trường hợp client tự retry sau network timeout; lớp bảo vệ chính là transaction và database constraints. |
| `RSK-11B-06` | Chưa có CI tự động trên GitHub Actions | **Low** | Chạy bắt buộc local regression (`vitest`, `typecheck`, `lint`, `build`, `git diff --check`) trước mọi bước Closeout. |

# GIỚI HẠN SẢN PHẨM & AN TOÀN VẬN HÀNH — REAL ESTATE MANAGEMENT (DOC-01C)

- **Phiên bản tài liệu:** 1.0 (MVP)
- **Ngày cập nhật:** 2026-12-21

---

## 1. Phạm vi sản phẩm MVP (Những gì hệ thống KHÔNG làm)
- **Single-user / Local-first:** Chỉ thiết kế cho 1 môi giới sử dụng trên máy cá nhân. Không hỗ trợ đa người dùng, không phân quyền RBAC, không kiến trúc SaaS đa khách thuê (multi-tenant).
- **Không phải sàn giao dịch / website đăng tin công khai:** Không có trang công khai cho khách bên ngoài tự đăng ký hay tự đăng tin.
- **Không phụ thuộc cloud hoặc dịch vụ trả phí bắt buộc.**

## 2. Nguyên tắc an toàn dữ liệu bắt buộc
- **Không tự động ghi đè BĐS:** Mọi thao tác thu thập URL hoặc nhập Excel/CSV không bao giờ tự động ghi đè dữ liệu BĐS mà bạn đã chỉnh sửa thủ công.
- **Phân tách thực thể:** `Property ≠ Source ≠ Source Record`, `Appointment ≠ PropertyViewing`, `Tiền đặt cọc (Deposit) ≠ Tiền thu hoa hồng (Commission Receipt)`.
- **Bảo vệ PII khi xuất Excel:** Mặc định không xuất tên và số điện thoại đầu chủ. Chỉ xuất khi người dùng chủ động tích chọn và xác nhận cảnh báo bảo mật (được kiểm soát ở cả backend và frontend).
- **Không xóa cứng dữ liệu tài chính:** Đợt thu hoa hồng chỉ hỗ trợ hủy/đảo bút toán (`VOIDED` / `REVERSED`) có lý do và dấu vết thời gian, tuyệt đối không `ON DELETE CASCADE` làm mất lịch sử dòng tiền.

## 3. Các giới hạn đã biết của bản MVP
1. **Thu thập dữ liệu chỉ hỗ trợ 1 URL công khai mỗi lần (OD-08-02 / OD-REM-06):** Không hỗ trợ quét hàng loạt nhiều URL, không vượt đăng nhập/CAPTCHA, không tự động tải ảnh.
2. **Phát hiện trùng lặp TQ-01:** Bộ chuẩn hóa địa giới hành chính (`VALID_PROVINCES`) hiện tập trung kiểm chứng cho **TP. Hồ Chí Minh và Hà Nội**; các tỉnh/thành khác vẫn lưu trữ bình thường nhưng độ phủ chuẩn hóa trùng lặp thấp hơn.
3. **Không có tính năng tự chấm điểm BĐS (OD-REM-08):** Đã loại bỏ thuật toán chấm điểm tự đặt khỏi MVP để tránh gây hiểu nhầm nghiệp vụ.
4. **Trạng thái module Tài chính & Hoa hồng (`/finance` — OD-REM-09):** Hiện đang hiển thị nhãn `NOT ACCEPTED — PENDING WP-11C OWNER ACCEPTANCE`. Chưa hỗ trợ công nợ ngoài hoa hồng (OD-11A-06) và chưa xây dựng bảng `commission_participants` nhiều người chia (OD-11A-03).
5. **Giao diện Mobile (`RQA-04` — Limitation đã được chấp nhận):** Trên màn hình nhỏ (`360px`–`390px`), một số nhãn trạng thái (`Đang hoạt động`, `Hợp lệ`) và nút thao tác trong bảng `/sources`, `/settings` có thể xuống 2–3 dòng; không gây mất chữ hay chặn thao tác.
6. **Chuông thông báo Topbar:** Sử dụng cơ chế làm mới định kỳ mỗi 30 giây (polling), không phải WebSocket push tức thời.
7. **Kiểm thử symlink trên Windows (`L-02`):** 1 bài test kiểm tra symlink trong bộ test Backup/Restore được bỏ qua (skip) trên Windows do giới hạn quyền tạo symlink của hệ điều hành.
8. **GitHub Actions CI:** Chưa cấu hình workflow CI tự động trên remote GitHub (`L-01`); mọi cổng kiểm thử hiện được chạy và xác minh trực tiếp cục bộ.

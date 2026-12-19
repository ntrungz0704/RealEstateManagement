# WP-11A — UX & INFORMATION ARCHITECTURE

## 1. Nguyên tắc UX cho môi giới cá nhân
- **Ít thao tác, không nhập dữ liệu trùng:** Từ trang chi tiết Khách hàng hoặc BĐS có thể tạo nhanh Lượt xem (`PropertyViewing`) → chuyển thành Thương vụ (`Deal`) → lập Thỏa thuận hoa hồng → ghi nhận Đợt thu tiền mà mọi thông tin liên quan tự động kế thừa.
- **Truy ngược nguồn gốc (Bidirectional Navigation):** Từ một dòng Thu/Chi bấm vào xem được Hoa hồng → Deal → BĐS & Khách hàng gốc.
- **Mở trang chi tiết đầy đủ (Full-page detail & edit):** Tiếp tục tuân thủ chuẩn UX đã chốt (ưu tiên trang riêng có nút Quay lại cho form dài như tạo/sửa Deal, Hoa hồng, BĐS thay vì modal nhỏ chật chội).

## 2. Cấu trúc Navigation đề xuất (Gọn, phân nhóm theo nghiệp vụ)
Thay vì thêm 12 mục rời rạc cùng cấp, gom thành 4 nhóm rõ ràng trên Sidebar:
1. **ĐIỀU HÀNH:**
   - `Tổng quan` (`/`) — Dashboard vận hành + tóm tắt tài chính (khi WP-11C hoàn tất).
2. **NGUỒN HÀNG:**
   - `Kho BĐS` (`/properties`)
   - `Shortlist & So sánh` (`/shortlist`)
   - `Thu thập & Import` (`/collection`, `/import`)
   - `Nguồn hàng` (`/sources`)
3. **KHÁCH HÀNG & GIAO DỊCH:**
   - `Khách hàng` (`/customers`) — tích hợp tab Nhu cầu, Lịch hẹn, Lượt xem, Deal của khách.
   - `Giao dịch (Deals)` (`/deals`) — quản lý thương vụ đang chạy, đặt cọc, công chứng, hoàn tất.
4. **TÀI CHÍNH & HỆ THỐNG:**
   - `Hoa hồng & Thu chi` (`/finance` — gộp 2 tab Hoa hồng & Sổ thu chi để giảm số mục sidebar, tránh giao diện phức tạp).
   - `Cài đặt & Sao lưu` (`/settings`)

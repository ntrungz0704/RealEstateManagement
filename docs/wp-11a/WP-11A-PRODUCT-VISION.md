# WP-11A — PRODUCT VISION: PERSONAL REAL ESTATE BROKERAGE OPERATING SYSTEM

## 1. Định vị sản phẩm
**RealEstateManagement** được định hướng trở thành **Personal Real Estate Brokerage Operating System** — hệ điều hành vận hành toàn diện cho một người môi giới bất động sản độc lập tại Việt Nam, quản lý xuyên suốt từ **nguồn hàng → khách hàng → dẫn khách → giao dịch → hoa hồng → dòng tiền thực nhận**.

## 2. Đối tượng sử dụng
- Môi giới bất động sản cá nhân (độc lập hoặc cộng tác viên nguồn hàng).
- Người trực tiếp tìm kiếm/xác minh nguồn hàng, tư vấn khách mua/thuê, dẫn khách đi xem nhà, theo dõi thương lượng/đặt cọc, và tự quản lý hoa hồng & chi phí hoạt động.

## 3. Nguyên tắc kiến trúc & sản phẩm (Bất biến trong MVP)
- **Local-first & Free-first:** Chạy cục bộ trên máy tính cá nhân (Windows/macOS/Linux), SQLite WAL + FTS5, không phụ thuộc cloud trả phí.
- **Single-user, Vietnamese-first, Desktop-first (responsive):** Ít thao tác, thuật ngữ sát thực tế môi giới Việt Nam, không rườm rà.
- **Modular Monolith:** Tái sử dụng tối đa các module đã nghiệm thu (`property`, `source`, `import`, `duplicate`, `customer`, `followup`, `shortlist`, `dashboard`, `backup`).

## 4. Ranh giới ngoài phạm vi (Non-Goals)
- Không phải sàn giao dịch / marketplace công khai.
- Không phải multi-tenant SaaS hay phần mềm quản lý sàn nhiều nhân viên (không RBAC trong MVP).
- Không phải phần mềm kế toán doanh nghiệp / ERP, không kết nối ngân hàng tự động, không tự động thanh toán.

## 5. 11 câu hỏi nghiệp vụ cốt lõi sản phẩm phải trả lời
1. Tôi đang có những nguồn hàng nào?
2. Nguồn nào còn tốt, nguồn nào cần xác minh?
3. Khách nào đang cần mua hoặc thuê?
4. Tôi đã giới thiệu BĐS nào cho khách?
5. Tôi đã dẫn khách đi xem những đâu?
6. Giao dịch nào đang có khả năng chốt?
7. Tôi dự kiến nhận được bao nhiêu hoa hồng?
8. Tôi đã thực nhận bao nhiêu tiền?
9. Tôi còn khoản nào phải thu?
10. Tôi đã chi bao nhiêu tiền cho hoạt động môi giới?
11. Dòng tiền thực tế của tôi trong tháng/quý là bao nhiêu?

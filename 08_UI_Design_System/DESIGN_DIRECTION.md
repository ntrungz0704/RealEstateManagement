# DESIGN DIRECTION — Định hướng thiết kế & Khả năng tiếp cận

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chưa triển khai frontend; đồng bộ với [UX_SPECIFICATION.md](file:///e:/RealEstateManagement/07_UX_Design/UX_SPECIFICATION.md) v1.0)

---

## 1. Định hướng thẩm mỹ cốt lõi (Core Aesthetic Direction) `[Confirmed]`

- **Professional Workspace:** Giao diện làm việc chuyên nghiệp cho người dùng sử dụng nhiều giờ mỗi ngày; hạn chế mỏi mắt, ưu tiên độ rõ ràng của dữ liệu.
- **International SaaS — Clean & Minimal:** Không rườm rà, không dùng hiệu ứng trang trí thừa (gradient sặc sỡ, đổ bóng nặng nề); mọi pixel đều phục vụ một mục đích nghiệp vụ.
- **Data-rich when necessary:** Bảng dữ liệu (BĐS, Khách hàng) và trang chi tiết 2 cột có mật độ thông tin cao, dễ quét bằng mắt (scannable), đặc biệt tối ưu cho số tiền **VND** và diện tích **m²**.
- **Premium but Restrained:** Cảm giác cao cấp đến từ sự chính xác của typography, đường viền mảnh (`1px`), khoảng cách đều đặn và phản hồi tương tác mượt mà.
- **Functional over Decorative:** Màu sắc nhấn (Accent) và màu ngữ nghĩa (Semantic) chỉ dùng cho hành động chính, trạng thái xác minh, điểm Matching và cảnh báo.

---

## 2. Phân tích sản phẩm tham khảo (Reference Analysis — Không sao chép giao diện)

| Khía cạnh | Học hỏi từ **Attio** | Học hỏi từ **Linear** | Học hỏi từ **Notion** | Học hỏi từ **HubSpot** | Áp dụng cho RealEstate CRM |
|---|---|---|---|---|---|
| **Layout** | Trang chi tiết 2 cột (thuộc tính trái, nội dung phải) rõ ràng. | Khung workspace gọn, tận dụng tối đa chiều ngang màn hình. | Khối nội dung linh hoạt, dễ mở rộng Custom Fields. | Phân tách rõ danh sách bảng và màn hình chi tiết khách hàng. | App Shell: Sidebar trái cố định (`240px`) + Topbar (`52px`) + Workspace rộng. |
| **Navigation** | Điều hướng theo đối tượng dữ liệu (Objects). | Phím tắt `Cmd/Ctrl+K` nhanh tức thì, sidebar tối giản. | Breadcrumb mảnh, dễ định vị cấp trang. | Nhóm CRM trực quan theo luồng công việc. | Sidebar 7 mục MVP + Global Search + Quick Actions trên Topbar. |
| **Typography** | Chữ sans-serif sắc nét, phân cấp rõ giữa nhãn và giá trị. | Cỡ chữ nhỏ gọn nhưng cực kỳ dễ đọc, dùng tabular-nums cho số. | Hệ thống tiêu đề rõ ràng cho ghi chú dài. | Phân biệt rõ tên thực thể và metadata phụ. | Font hỗ trợ tiếng Việt hoàn hảo (`Inter`), `tabular-nums` cho giá VND/m². |
| **Spacing** | Khoảng thở vừa phải giữa các nhóm thuộc tính. | Mật độ thông tin chặt chẽ, tiết kiệm cuộn trang. | Khoảng cách khối nội dung thoáng cho phần Notes. | Phân tách rõ các thẻ hoạt động trong timeline. | Hệ lưới chuẩn `4px` (4, 8, 12, 16, 24, 32px). |
| **Color Usage** | Nền trung tính sáng, badge màu pastel dịu mắt. | Đường viền tinh tế, màu accent rất tiết chế. | Nền trắng/xám nhạt làm nổi bật nội dung chữ. | Màu trạng thái Pipeline rõ ràng, dễ phân biệt. | 90% Neutral (trắng/xám), 10% Accent & Semantic Badges. |
| **Tables** | Bảng dữ liệu giàu thông tin, lọc linh hoạt. | Dòng bảng gọn, hover nhẹ, thao tác nhanh. | Tùy biến cột hiển thị theo nhu cầu. | Cột cố định, lọc và sắp xếp trực tiếp. | Sticky header, canh phải số liệu, Filter Chips + Bulk Action Bar. |
| **Forms** | Chỉnh sửa inline hoặc drawer mượt mà. | Form ngắn gọn, validate rõ ràng, hỗ trợ bàn phím. | Nhập ghi chú tự nhiên, không gò bó. | Nhóm trường theo ngữ cảnh rõ ràng. | Drawer phải (`640px`) có footer cố định, validate on-blur. |
| **Interaction** | Hover hiện hành động phụ, giảm nhiễu thị giác. | Phản hồi tức thì, Toast gọn gàng. | Kéo/chọn linh hoạt. | Timeline tương tác liền mạch. | Contextual Actions, Confirmation Dialog cho thao tác nhạy cảm. |

---

## 3. Tiêu chuẩn Khả năng tiếp cận (Accessibility — WCAG 2.1 AA) `[Proposed]`

1. **Keyboard Navigation:** Mọi thành phần tương tác (Button, Input, Select, Table Row, Modal, Drawer, Tabs) đều điều hướng được bằng `Tab` / `Shift+Tab`, `Enter`, `Space`, `Esc` và phím mũi tên. Focus trap bắt buộc khi mở Modal/Drawer.
2. **Focus Visibility:** Mọi phần tử đang nhận focus phải có vòng sáng `focus-visible` rõ ràng (`2px solid` màu Primary Focus Ring, offset `2px`), không bao giờ xóa `outline` mà không có thay thế.
3. **Contrast (Độ tương phản):** Văn bản chính đạt tỷ lệ tương phản tối thiểu **4.5:1** trên nền; văn bản lớn/tiêu đề và thành phần UI (viền input, icon chính) đạt tối thiểu **3:1**.
4. **Semantic Structure:** Sử dụng đúng thẻ ngữ nghĩa (`<nav>`, `<main>`, `<header>`, `<table>`, `<button>`, `<h1>`–`<h3>` theo thứ tự cấp bậc).
5. **Form Labels:** Mọi ô nhập liệu đều có `<label>` gắn trực tiếp (`for`/`id`), dấu `*` cho trường bắt buộc kèm `aria-required="true"`, và thông báo lỗi gắn `aria-describedby` + `aria-invalid="true"`.
6. **Screen Reader Support:** Các nút chỉ có icon (như nút Yêu thích, Đóng Drawer, Chuông thông báo) bắt buộc có `aria-label` bằng tiếng Việt rõ ràng; Toast sử dụng `role="status"` hoặc `aria-live="polite"`.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng định hướng thiết kế, phân tích sản phẩm tham khảo và tiêu chuẩn Accessibility. |

# COMPONENT SPECIFICATION — Đặc tả 19 Thành phần UI cốt lõi

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chưa triển khai frontend; đồng bộ với [DESIGN_TOKENS.md](file:///e:/RealEstateManagement/08_UI_Design_System/DESIGN_TOKENS.md) v1.0)

---

## Quy ước Trạng thái chuẩn (Standard State Matrix)
Mọi component tương tác tuân thủ bộ trạng thái chuẩn dưới đây (áp dụng các trạng thái phù hợp với từng loại):
- **Default:** Trạng thái nghỉ chuẩn theo token.
- **Hover:** Phản hồi thị giác nhẹ khi di chuột (`--bg-subtle` hoặc `--accent-hover`).
- **Focus:** Vòng sáng `focus-visible` (`2px solid --focus-ring`, offset `2px`).
- **Active:** Trạng thái đang nhấn giữ hoặc đang kích hoạt.
- **Disabled:** Giảm độ mờ (`opacity: 0.5`), `cursor: not-allowed`, không nhận sự kiện click/focus.
- **Loading:** Hiển thị spinner nhỏ hoặc skeleton, khóa tương tác trùng lặp.
- **Error:** Viền màu `--danger` (`#B91C1C`), nền tint nhẹ hoặc thông báo lỗi ngay bên dưới.
- **Selected:** Nền `--accent-subtle` (`#EFF6FF`), chữ/viền `--accent-primary` (`#2563EB`).

---

## Đặc tả chi tiết 19 Components

| STT | Component | Biến thể & Cấu trúc | Trạng thái hỗ trợ | Ghi chú Nghiệp vụ & Accessibility |
|---|---|---|---|---|
| **1** | **Button** | `Primary`, `Secondary` (viền), `Ghost`, `Danger`, `Icon-only`. Cỡ: `sm (32px)`, `md (36px)`. | Default, Hover, Focus, Active, Disabled, Loading | Nút Icon-only bắt buộc có `aria-label`. Trạng thái Loading giữ nguyên chiều rộng nút để tránh giật layout. |
| **2** | **Input** | Text, Number (định dạng tự động dấu phân tách hàng nghìn cho VND), Password, Textarea. | Default, Hover, Focus, Disabled, Error | Luôn đi kèm `<label>`, hỗ trợ đơn vị hậu tố (`₫`, `m²`), hiển thị lỗi ngay bên dưới (`aria-invalid`). |
| **3** | **Select** | Single Select, Multi-select (dùng cho Khu vực, Loại hình BĐS), Searchable Select. | Default, Hover, Focus, Active (Open), Disabled, Error, Selected | Điều hướng bằng phím mũi tên lên/xuống, chọn bằng `Enter`, đóng bằng `Esc`. |
| **4** | **Search** | Global Search (`Ctrl+K` Command Palette) và Property Natural Language Search Bar. | Default, Hover, Focus, Active (Typing), Loading, Error | Có nút `×` xóa nhanh từ khóa; hiển thị gợi ý phím tắt `Ctrl+K`. |
| **5** | **Data Table** | Sticky header, Checkbox chọn dòng (Bulk Actions), Sortable column, Action column. | Default, Hover (row), Focus, Selected (row), Loading (skeleton), Empty, Error | Số liệu VND/m² canh phải với `tabular-nums`; dùng thẻ `<table>`, `<thead>`, `<th scope="col">`. |
| **6** | **Filter** | Filter Bar (dropdown tiêu chí) + Filter Chips (thẻ điều kiện đang bật có nút `×`). | Default, Hover, Focus, Active (Applied), Selected, Disabled | Luôn có nút *Đặt lại tất cả* khi có `>= 1` bộ lọc đang bật. |
| **7** | **Badge** | Semantic Pill (`Success`, `Warning`, `Danger`, `Info`, `Neutral`), Count Badge. | Default *(tĩnh)*; Hover/Focus nếu là Badge tương tác | Dùng cho Trạng thái BĐS, Xác minh, Pipeline Stage, Điểm Matching. Không chỉ dựa vào màu — luôn có chữ rõ nghĩa. |
| **8** | **Card** | KPI Summary Card, Property Matching Card (chứa Match Explanation), Info Panel Card. | Default, Hover *(nếu click được)*, Focus, Selected, Loading | Viền `1px solid --border-subtle`, padding `16px–20px`, không đổ bóng nặng. |
| **9** | **Tabs** | Horizontal Underline Tabs (dùng trong `PROP-002`, `CRM-002`), hỗ trợ Count Badge. | Default, Hover, Focus, Selected (Active tab), Disabled | Dùng `role="tablist"`, `role="tab"`, `aria-selected`; điều hướng phím Trái/Phải. |
| **10** | **Sidebar** | Fixed Left (`240px`), chia Navigation Groups, có Badge số lượng (ví dụ `Thu thập [2]`). | Default, Hover, Focus, Selected (Current route) | Thu gọn thành Drawer ở breakpoint `md/sm`; dùng `<nav aria-label="Điều hướng chính">`. |
| **11** | **Breadcrumb** | Tối đa 3 cấp phân cách bằng `/`, cấp cuối là text hiện tại (không click). | Default, Hover (link), Focus | Dùng `<nav aria-label="Breadcrumb">`, mục cuối gắn `aria-current="page"`. |
| **12** | **Modal** | Centered Dialog (`480px–640px`), Header + Body + Sticky Footer, Backdrop mờ. | Open, Loading (submit), Error (inline) | Bắt buộc Focus Trap, đóng bằng `Esc` (trừ khi đang xử lý tác vụ quan trọng như Restore). |
| **13** | **Drawer** | Right Slide-over (`560px–720px`), dùng cho Form tạo/sửa (`PROP-003`, `CRM-003`) & `NOTI-001`. | Open, Loading, Error | Cảnh báo xác nhận nếu người dùng đóng khi có thay đổi chưa lưu. |
| **14** | **Dropdown** | Menu hành động (`+ Tạo mới`, hành động dòng bảng, chuyển trạng thái nhanh). | Default, Hover, Focus, Active (Open), Disabled, Selected | Tự động lật hướng (flip) khi sát mép màn hình; điều hướng bằng phím mũi tên. |
| **15** | **Toast** | Góc dưới-phải, 4 loại (`Success`, `Info`, `Warning`, `Error`), có nút đóng `×`. | Active (Visible), Hover (tạm dừng auto-dismiss) | `role="status"` / `aria-live="polite"`; tự đóng sau 4–5 giây (trừ `Error`). |
| **16** | **Tooltip** | Giải thích ngắn gọn cho nút icon hoặc tiêu chí điểm Matching, delay nhẹ `300ms`. | Hover, Focus | Không chứa nội dung tương tác phức tạp; hỗ trợ hiển thị khi focus bàn phím. |
| **17** | **Pagination** | Hiển thị `1–20 / tổng số`, nút Trước/Sau, chọn số trang và cỡ trang (`20/50/100`). | Default, Hover, Focus, Selected (Current page), Disabled | Giữ nguyên vị trí trang khi quay lại từ trang chi tiết. |
| **18** | **Empty State** | Icon nét mảnh + Tiêu đề ngắn + Mô tả lý do + 1 nút CTA chính (ví dụ *Xóa bộ lọc* hoặc *Thêm BĐS*). | Default | Phân biệt rõ *Chưa có dữ liệu lần đầu* và *Không có kết quả tìm kiếm*. |
| **19** | **Loading State** | Skeleton (cho Table, Card, Detail 2 cột) và Spinner nhỏ (cho Button, Action cục bộ). | Loading | Không dùng full-screen blocking loader cho các thao tác tải dữ liệu bảng thông thường. |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Đặc tả 19 component UI cốt lõi cùng ma trận trạng thái và yêu cầu Accessibility. |

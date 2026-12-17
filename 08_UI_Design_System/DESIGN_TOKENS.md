# DESIGN TOKENS — Hệ thống Token thiết kế (Light Mode Default)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Chưa triển khai frontend; tối ưu cho tiếng Việt & Desktop-first)

---

## 1. Color Palette (Bảng màu trung tính & tiết chế)

### Neutral Colors (Bề mặt, Chữ & Đường viền — ~90% giao diện)
| Token | Giá trị Hex | Mục đích sử dụng |
|---|---|---|
| `--bg-canvas` | `#F8FAFC` | Nền tổng thể vùng làm việc (Workspace canvas). |
| `--bg-surface` | `#FFFFFF` | Nền thẻ (Card), Bảng dữ liệu, Modal, Drawer. |
| `--bg-subtle` | `#F1F5F9` | Nền Sidebar, Header bảng, trạng thái Hover nhẹ, nền Input disabled. |
| `--border-subtle` | `#E2E8F0` | Đường viền mặc định (`1px`) của Card, Table, Sidebar, Divider. |
| `--border-strong` | `#CBD5E1` | Viền Input mặc định, viền hover. |
| `--text-primary` | `#0F172A` | Tiêu đề, nội dung chính, giá trị số liệu (Contrast > 15:1 trên trắng). |
| `--text-secondary` | `#475569` | Nhãn phụ, metadata, mô tả ngắn (Contrast > 7:1). |
| `--text-muted` | `#64748B` | Placeholder, thời gian phụ, text disabled (Contrast >= 4.5:1). |

### Brand / Primary Accent (Tiết chế — Hành động chính & Focus)
| Token | Giá trị Hex | Mục đích sử dụng |
|---|---|---|
| `--accent-primary` | `#2563EB` | Nút hành động chính (Primary Button), Tab đang chọn, Link quan trọng. |
| `--accent-hover` | `#1D4ED8` | Trạng thái Hover của Primary Button. |
| `--accent-subtle` | `#EFF6FF` | Nền mục Sidebar đang chọn (Selected), nền Filter Chip đang bật. |
| `--focus-ring` | `#3B82F6` | Vòng Focus (`2px`) cho Accessibility. |

### Semantic Status Colors (Xác minh, Matching, Pipeline & Cảnh báo)
| Nhóm | Text/Icon | Background (Badge) | Border | Ứng dụng nghiệp vụ |
|---|---|---|---|---|
| **Success** | `#15803D` | `#F0FDF4` | `#BBF7D0` | Đã xác minh đủ (`VERIFIED`), Matching cao (`>= 70`), Backup thành công, `Won`. |
| **Warning** | `#B45309` | `#FFFBEB` | `#FDE68A` | Xác minh 1 phần (`PARTIAL`), Nghi ngờ trùng (`PENDING_REVIEW`), Lệch giá nhẹ, Cảnh báo Crawler. |
| **Danger** | `#B91C1C` | `#FEF2F2` | `#FECACA` | Lỗi dữ liệu, Xác minh có vấn đề (`ISSUE_FOUND`), Xóa mềm, `Lost`, Backup thất bại. |
| **Info** | `#0369A1` | `#F0F9FF` | `#BAE6FD` | Trạng thái thông tin, `NEW`, `CONTACTED`, Ghi chú thiếu dữ liệu Matching. |

---

## 2. Typography Scale (Hỗ trợ đầy đủ dấu tiếng Việt)

- **Font Family:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Numeric Feature:** Bắt buộc bật `font-variant-numeric: tabular-nums;` cho mọi cột **Giá (VND)**, **Diện tích (m²)**, **Điểm Matching** và **Ngày tháng** để các chữ số thẳng hàng tuyệt đối trong bảng.

| Token | Size / Line-Height | Weight | Ứng dụng |
|---|---|---|---|
| `--text-page-title` | `20px / 28px` | `600` (SemiBold) | Tiêu đề trang (`Kho Bất động sản`, `Tổng quan`). |
| `--text-section-title` | `16px / 24px` | `600` (SemiBold) | Tiêu đề khối, tiêu đề Modal/Drawer. |
| `--text-card-title` | `14px / 20px` | `600` (SemiBold) | Tiêu đề Card, Tên thực thể chính trong bảng. |
| `--text-body` | `14px / 20px` | `400` (Regular) | Văn bản nội dung, ô nhập liệu, giá trị bảng. |
| `--text-body-sm` | `13px / 18px` | `400` / `500` | Nội dung bảng mật độ cao, nhãn trường (Form Label), Filter Chips. |
| `--text-caption` | `12px / 16px` | `400` / `500` | Metadata, Badge, Breadcrumb, Helper text, Error text. |

---

## 3. Spacing Scale, Border Radius, Borders & Elevation

- **Spacing Scale (Hệ số nhân `4px`):** `4px` (`space-1`), `8px` (`space-2`), `12px` (`space-3`), `16px` (`space-4`), `20px` (`space-5`), `24px` (`space-6`), `32px` (`space-8`), `48px` (`space-12`).
- **Border Radius:**
  - `--radius-sm`: `4px` (Badge, Checkbox, Tooltip)
  - `--radius-md`: `6px` (Button, Input, Select, Dropdown Item)
  - `--radius-lg`: `8px` (Card, Table Container, Popover)
  - `--radius-xl`: `12px` (Modal)
  - `--radius-full`: `9999px` (Filter Chip, Pill Badge)
- **Borders:** Mặc định `1px solid var(--border-subtle)` cho phân tách cấu trúc (ưu tiên đường viền mảnh thay vì bóng đổ lớn).
- **Shadows & Elevation:**
  - `Level 0` (Flat): Canvas, Sidebar, Table (`none`).
  - `Level 1` (Subtle Card): `0 1px 2px rgba(15, 23, 42, 0.05)`.
  - `Level 2` (Dropdown / Popover / Toast): `0 4px 12px rgba(15, 23, 42, 0.08)`.
  - `Level 3` (Modal / Drawer): `0 12px 32px rgba(15, 23, 42, 0.14)` kèm backdrop `rgba(15, 23, 42, 0.35)`.

---

## 4. Iconography, Breakpoints & Grid System

- **Iconography:** Bộ icon nét mảnh đồng nhất (tham khảo phong cách `Lucide`, stroke `1.5px`), kích thước chuẩn: `16px` (inline/button/table), `18px` (sidebar), `20px` (topbar/header), `32–40px` (Empty State).
- **Breakpoints (Desktop-first):**
  - `xl` (`>= 1440px`): Desktop rộng (Sidebar `240px`, nội dung tối đa `1440px`, đầy đủ cột bảng).
  - `lg` (`1200px – 1439px`): Laptop chuẩn (Sidebar `220px`, 12 cột, gutter `20px`).
  - `md` (`768px – 1199px`): Tablet (Sidebar thu gọn thành icon hoặc Drawer, Detail View chuyển 1 cột).
  - `sm` (`< 768px`): Mobile (Sidebar dạng Drawer, bảng chuyển sang Card List).
- **Grid System:** 12 cột linh hoạt, padding trang `24px` (desktop) / `16px` (tablet/mobile), gutter `16px–20px`.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Định nghĩa bộ Design Tokens chuẩn hóa cho màu sắc, typography, spacing, elevation và grid. |

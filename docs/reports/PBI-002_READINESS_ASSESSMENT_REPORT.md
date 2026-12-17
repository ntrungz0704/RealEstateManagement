# PBI-002 — Readiness Assessment & Implementation Plan

> **Dự án:** Real Estate CRM & Property Source Management  
> **PBI đánh giá:** `PBI-002 — App Shell & Navigation`  
> **Ngày đánh giá:** 2026-12-17  
> **Base Branch / Commit SHA:** `fix/pbi-001-r04-lockout-ordering-remediation` (`1eedfb22de74420bedffaee7cb271c96c3ff5289`)  
> **Review Branch:** `review/pbi-002-readiness`  
> **Trạng thái đánh giá:** **`READY WITH LIMITATIONS`** *(Chờ Project Owner phê duyệt trước khi bắt đầu implementation)*

---

## 1. Executive Summary
- **Overall Status:** **`READY WITH LIMITATIONS`**.
- **Lý do:** PBI-001 (Single-user Authentication) và Wave 0 (Project Scaffolding) đã hoàn thiện và kiểm thử đầy đủ (`24/24` backend tests, `3/3` frontend tests). Kiến trúc điều hướng (`SITEMAP.md`, `NAVIGATION.md`), hệ thống thiết kế (`DESIGN_TOKENS.md`, `COMPONENT_SPEC.md`) và tiêu chí nghiệm thu (`AC-002`) đã được xác định rõ.
- **Những điều kiện còn thiếu (Limitations):**
  1. Các màn hình đích của 7 mục Sidebar (`DASH-001`, `PROP-001`, `SHRT-001`, `COLL-001`, `SRC-001`, `CRM-001`, `SET-001`) chưa được triển khai (thuộc `PBI-003` đến `PBI-019`) → cần thống nhất dùng **placeholder/empty workspace routes** có bảo vệ auth cho các mục chưa triển khai.
  2. Chưa có thư viện routing (`react-router-dom` hoặc giải pháp tương đương) trong `app/frontend/package.json` → cần Project Owner xác nhận lựa chọn router hoặc state/URL routing trước khi code.
  3. **Global Search (`Ctrl+K` / `Cmd+K`)** trong `PBI-002` chỉ có khung UI/command palette và endpoint `/api/v1/search` ở mức rỗng/placeholder vì chưa có bảng nghiệp vụ (`properties`, `property_sources`, `customers`) trong SQLite.

---

## 2. PBI-002 Scope
Nguồn chính thức: [09_MVP_Planning/PRODUCT_BACKLOG.md](../../09_MVP_Planning/PRODUCT_BACKLOG.md), [03_Information_Architecture/NAVIGATION.md](../../03_Information_Architecture/NAVIGATION.md), [09_MVP_Planning/ACCEPTANCE_CRITERIA.md](../../09_MVP_Planning/ACCEPTANCE_CRITERIA.md) (`AC-002`).

- **Business Objective:** Cung cấp khung làm việc thống nhất (Professional Workspace, Desktop-first, 100% tiếng Việt) giúp người quản lý điều hướng nhanh giữa các module MVP, tìm kiếm toàn cục bằng phím tắt và thao tác tạo mới theo ngữ cảnh.
- **User Stories:**
  - Là người quản lý BĐS đã đăng nhập, tôi muốn thấy Sidebar gồm đúng 7 mục MVP (không lẫn Future Scope) để di chuyển nhanh giữa các khu vực làm việc.
  - Là người quản lý BĐS, tôi muốn nhấn `Ctrl+K` / `Cmd+K` để mở Global Search từ bất kỳ đâu.
  - Là người quản lý BĐS, tôi muốn thấy Breadcrumb, menu Quick Actions (`+ Tạo mới`) và Notification Center trigger trên Topbar.
- **Functional Requirements:**
  - **Sidebar (7 mục MVP theo thứ tự):** (1) Tổng quan (`DASH-001`), (2) Kho BĐS (`PROP-001`), (3) Shortlist & So sánh (`SHRT-001`), (4) Thu thập dữ liệu (`COLL-001`), (5) Nguồn hàng (`SRC-001`), (6) Khách hàng (`CRM-001`), (7) Cài đặt & Sao lưu (`SET-001`, gồm tài khoản/đổi mật khẩu `SET-003` đã có từ PBI-001).
  - **Topbar:** Breadcrumb (tối đa 3 cấp), Global Search trigger (`Ctrl+K` / `Cmd+K`), Quick Actions (`+ Tạo mới`), Notification Center trigger (`NOTI-001` placeholder), nút Đăng xuất.
  - **Responsive:** Desktop-first (`240px` sidebar), thu gọn thành Drawer ở breakpoint `md`/`sm` (`< 1200px`).
- **Acceptance Criteria (`AC-002`):**
  - *Given* người dùng đã đăng nhập, *When* truy cập ứng dụng trên desktop, *Then* Sidebar hiển thị đúng 7 mục MVP (không hiển thị Marketing/Transaction/Documents), Topbar hiển thị Breadcrumb, Quick Actions và phím tắt `Ctrl+K` / `Cmd+K` mở Global Search.
- **Out-of-Scope Items:** Không triển khai nghiệp vụ bên trong `PBI-003`–`PBI-019` (chưa tạo bảng `property_sources`, `properties`, `customers`); không hiển thị Marketing/Transaction/Documents trong Sidebar; không có nút chuyển ngôn ngữ (`OQ-04`).

---

## 3. Existing Implementation Audit (Commit `1eedfb22de74420bedffaee7cb271c96c3ff5289`)

### Những gì đã có
- **Backend (`app/backend/`):**
  - `src/app.ts`, `src/server.ts`: Fastify server bind `127.0.0.1:3001`, CORS `http://127.0.0.1:5173` (`credentials: true`), Global Error Handler (`src/core/errors/errorHandler.ts`), `/api/v1/health`.
  - `src/modules/auth/`: `auth.routes.ts` (`/status`, `/setup`, `/login`, `/logout`, `/me`, `/password`), `createRequireAuth` middleware, `auth.service.ts` (OWASP scrypt `N=32768,r=8,p=3`, 24h session, 5-attempt/15m lockout), `cookie.ts` (`HttpOnly; SameSite=Strict`).
  - `src/core/db/`: `sqlite.ts` (`@libsql/client` WAL + FTS5 + `busy_timeout`), `migrate.ts` (`user_accounts`, `auth_sessions`).
- **Frontend (`app/frontend/`):**
  - `src/App.tsx`: Kiểm tra `/api/v1/auth/status`, render `AuthPage` (`setup`/`login`) khi chưa đăng nhập, hoặc màn hình chào + đổi mật khẩu đơn giản khi đã đăng nhập.
  - `src/modules/auth/`: `auth.api.ts`, `AuthPage.tsx`.
  - `tailwind.config.ts`: Đã cấu hình sẵn bảng màu Design Tokens (`canvas`, `surface`, `subtle`, `border-subtle`, `border-strong`, `text-primary`, `text-secondary`, `text-muted`, `accent`).
  - `package.json`: Đã cài `lucide-react`, `@radix-ui/react-slot`, `clsx`, `tailwind-merge`, `@tanstack/react-table`.

### Những gì chưa có
- Chưa có `AppShell` layout (`Sidebar`, `Topbar`, `Breadcrumb`, `GlobalSearchModal`, `QuickActionsMenu`, `NotificationDrawer` placeholder).
- Chưa có client-side routing giữa 7 route MVP và `SET-003` (tài khoản/đổi mật khẩu).
- Chưa có `GET /api/v1/search` trên backend (hoặc trả kết quả rỗng có cấu trúc cho đến khi Wave 1/Wave 3 có bảng dữ liệu).
- Chưa có cấu trúc `i18n` translation keys (`OQ-04`: chuẩn bị kiến trúc, 100% tiếng Việt).

---

## 4. Architecture & Dependency Analysis
- **Prerequisite PBIs:** `Wave 0` (DONE) và `PBI-001` (DONE — đã có `createRequireAuth` & session cookie).
- **Database Implications:** **Không** cần thêm bảng hoặc migration SQLite mới cho `PBI-002`.
- **Backend Implications:** Cần bổ sung endpoint `GET /api/v1/search?q=...` được bảo vệ bởi `createRequireAuth` (trả về `{ data: { properties: [], customers: [], sources: [] } }` ở giai đoạn chưa có bảng nghiệp vụ).
- **Frontend Implications:**
  - Tổ chức `src/layouts/AppShell.tsx`, `src/layouts/Sidebar.tsx`, `src/layouts/Topbar.tsx`, `src/components/GlobalSearchModal.tsx`, `src/shared/i18n/vi.ts`.
  - Chuyển màn hình đổi mật khẩu hiện tại trong `App.tsx` vào route `/settings/account` (`SET-003`) bên trong `AppShell`.
  - Các route chưa triển khai (`/`, `/properties`, `/shortlist`, `/collection`, `/sources`, `/customers`, `/settings`) hiển thị Empty/Coming-in-next-PBI workspace sạch sẽ bằng tiếng Việt.

---

## 5. Security & Data Integrity Review
- **Threats & Safeguards:**
  - Mọi endpoint mới (như `/api/v1/search`) bắt buộc gắn `{ preHandler: [requireAuth] }` để không rò rỉ dữ liệu khi chưa đăng nhập.
  - Khi nhận `401` từ bất kỳ API nào trong `AppShell`, frontend phải tự động xóa state user và chuyển về màn hình đăng nhập `AUTH-001` kèm thông báo hết phiên.
  - Không lưu dữ liệu nhạy cảm vào `localStorage`; giữ nguyên cơ chế `HttpOnly; SameSite=Strict` cookie.
  - Không mở thêm CORS origin ngoài `http://127.0.0.1:5173`.

---

## 6. Test Strategy
- **Backend API Tests:** Kiểm tra `GET /api/v1/search` trả `401` khi chưa đăng nhập và trả `200` với cấu trúc chuẩn khi đã đăng nhập.
- **Frontend Component & Integration Tests (`Vitest + Testing Library`):**
  - Sidebar hiển thị đúng 7 mục MVP, **không** hiển thị Marketing/Transaction/Documents.
  - Phím tắt `Ctrl+K` / `Cmd+K` mở Global Search modal và `Esc` đóng modal.
  - Breadcrumb cập nhật đúng khi chuyển route; Quick Actions mở menu `+ Tạo mới`.
  - Chuyển sang `/settings/account` vẫn thao tác được đổi mật khẩu & đăng xuất từ PBI-001.
- **Regression Tests:** Chạy lại toàn bộ `24` backend tests + frontend tests + `typecheck` + `lint` + `build` + `format:check`.

---

## 7. Open Questions cho Project Owner

| ID | Vấn đề | Các phương án hợp lý | Ưu / Nhược điểm | Khuyến nghị kỹ thuật | Ảnh hưởng nếu chưa quyết định |
|---|---|---|---|---|---|
| **OQ-PBI02-01** | **Client-side Routing trên Frontend** | **A:** Cài `react-router-dom` (MIT).<br>**B:** Tự viết state/hash router nhẹ không thêm dependency. | **A:** Chuẩn công nghiệp, hỗ trợ Browser Back/Forward, URL bookmarking và `AC-007` giữ filter qua URL.<br>**B:** 0 dependency nhưng dễ lỗi khi xử lý nested routes & query params sau này. | **Phương án A** (`react-router-dom`). | Dev không biết có được phép thêm package `react-router-dom` hay không. |
| **OQ-PBI02-02** | **Hành vi các mục Sidebar chưa có PBI** | **A:** Hiển thị trang Placeholder tiếng Việt rõ ràng (*"Chức năng đang ở lộ trình PBI tiếp theo"*).<br>**B:** Khóa/disable các mục chưa làm. | **A:** Kiểm thử được đầy đủ điều hướng, Breadcrumb và `AC-002` ngay.<br>**B:** Không test được điều hướng qua các route. | **Phương án A** (Placeholder workspace sạch). | Có thể gây hiểu nhầm giữa UX mong đợi và trạng thái hoàn thành từng PBI. |

---

## 8. Implementation Plan (Chia nhỏ theo Dependency)
1. **Task 2.1 — Backend Search Shell:** Thêm `GET /api/v1/search` (bảo vệ bởi `requireAuth`, Zod query validation) + API test. *Dependencies:* `PBI-001`.
2. **Task 2.2 — Frontend i18n Keys & Router Setup:** Tạo `src/shared/i18n/vi.ts` (chuẩn bị key cho `OQ-04`) và cấu hình router cho 7 route chính + `/settings/account`. *Dependencies:* `OQ-PBI02-01`.
3. **Task 2.3 — AppShell, Sidebar (7 mục MVP) & Topbar (Breadcrumb, Quick Actions, Notification trigger):** Dựng layout theo `DESIGN_TOKENS.md` & `NAVIGATION.md`, responsive Drawer trên `md`/`sm`. *Dependencies:* Task 2.2.
4. **Task 2.4 — Global Search Modal (`Ctrl+K` / `Cmd+K`) & Kết nối `SET-003`:** Tích hợp phím tắt `Ctrl+K`/`Cmd+K`, gọi `/api/v1/search`, đưa màn hình đổi mật khẩu PBI-001 vào `/settings/account`, xử lý `401` session expired. *Dependencies:* Task 2.1, Task 2.3.
5. **Task 2.5 — Testing & Regression:** Viết frontend tests cho `AC-002`, chạy toàn bộ regression suite. *Dependencies:* Task 2.4.

---

## 9. Final Readiness Decision
- **Quyết định:** **`READY WITH LIMITATIONS`** — Có thể bắt đầu implementation `PBI-002` ngay sau khi Project Owner:
  1. Xác nhận `OQ-PBI02-01` (cho phép cài `react-router-dom` hoặc dùng router nhẹ).
  2. Xác nhận `OQ-PBI02-02` (dùng Placeholder workspace cho các route chưa có PBI).
  3. Cấp **Implementation Authorization** cho `PBI-002`.

---

## 10. Git Evidence
- **Base Branch & SHA:** `fix/pbi-001-r04-lockout-ordering-remediation` (`1eedfb22de74420bedffaee7cb271c96c3ff5289`)
- **Review Branch:** `review/pbi-002-readiness`
- **Changed Files:** Chỉ thêm `docs/reports/PBI-002_READINESS_ASSESSMENT_REPORT.md` (**0** thay đổi source code, **0** thay đổi schema/dependencies).
- **Commit SHA, URLs & Push Result:** Ghi nhận trực tiếp từ kết quả `git commit` và `git push` trong thông báo bàn giao cuối cùng.

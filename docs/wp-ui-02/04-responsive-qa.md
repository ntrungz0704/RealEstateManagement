# WP-UI-02 — Responsive UI QA Report

**Target Origin (Host-Verified):** `http://localhost:5173`  
**Mode:** Strictly Read-Only (zero mutations to live DB)  
**Console Errors:** `0`  
**HTTP ≥ 400 Network Errors:** `0`

## 1. Desktop (`1280×800`) Verification
All 9 primary routes rendered cleanly with Enterprise Navy Sidebar (`sticky`), Sticky Topbar, and consistent `PageContainer`/`PageHeader` hierarchy:
- `/` (Dashboard): 4 KPI cards (`5.585` BĐS), operational widgets, `Dòng tiền & Hoa hồng cá nhân` (`Chờ kích hoạt WP-11C`).
- `/properties` (Kho BĐS): Quick Filter Chips, `Cột (9/11)` toggle, `GIÁ / M²`, `Phường / Quận`, `Thiên Khôi CSV · Đã xác minh`, `Maps` Google Maps links inside controlled horizontal table scroll, sticky right `Thao tác` column.
- `/shortlist`: Clean consulting header + empty-state CTA.
- `/collection`: `CollectionHubPage` with `OD-10A-02` safety badge, Import Wizard card, Duplicate Queue card, and WP-08 notice.
- `/sources`: Source Profiles table (`Thiên Khôi CSV`, `Nguồn Dup Boundary`).
- `/customers`: Customer CRM search, stage/source filters, empty state.
- `/viewings`: PropertyViewing list & outcome filter.
- `/deals`: Deal list & status filter.
- `/settings`: Backup & Restore table with 2 existing backup entries.

## 2. Mobile (`390×844`) Verification
- `/`: **PASS** — `html`/`body`/`main` bounding box width = `375px` inside `390px` viewport; zero document-level horizontal overflow; hamburger drawer and stacked KPI cards rendered cleanly.
- `/properties`: **PASS** — `html`/`body`/`main` bounding box width = `375px` inside `390px` viewport; zero document-level horizontal overflow; wrapped action buttons and stacked filters rendered cleanly.

## 3. Limitations Noted
- Browser visual sweep was executed at representative Desktop (`1280×800`) and Mobile (`390×844`) viewports; exhaustive 6-viewport (`360/390/768/1024/1280/1440`) automated screenshot matrix was not run.

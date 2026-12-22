# WP-GOV-01 — Full Repository Audit, State Reconciliation & Executive Final Report

> **Mode:** STRICT READ-ONLY AUDIT & PLANNING (0 source/schema/DB/Git mutations)  
> **Repository:** `ntrungz0704/RealEstateManagement` (`E:\RealEstateManagement`)  
> **Audit Date:** 2026-12-22  
> **Integrated into `docs/roadmap/` via:** `WP-GOV-02`

---

## 1. Git & Repository Baseline (`GIT_REPOSITORY_BASELINE`)

| Item | Verified Value | Status |
|---|---|---|
| **`main` & `origin/main` SHA** | `6e9c95cdd349e6a6a85cd1461820deec70e8d6c8` (PR #28 `WP-IMAGE-01E-Polish`) | `VERIFIED` |
| **Unmerged Branch 1** | `feat/wp-image-01f-excel-csv-image-discovery` (`42a4a48`, 2 commits ahead of `main`, pushed to `origin`, PR not yet merged) | `VERIFIED` |
| **Unmerged Branch 2** | `fix/customer-name-location-separation` (`133f2a7`, 3 commits ahead of `main`, pushed to `origin`, PR not yet merged) | `VERIFIED` |
| **Working Tree (Tracked)** | Clean (0 modified tracked files) | `VERIFIED` |
| **Repo Hygiene Concerns** | Untracked `node_modules.corrupted/`, `node_modules.corrupted.20261220/`, untracked `docs/reports/*`, `app/backend/data-backups/` | `VERIFIED` |
| **Active Local DB** | `app/backend/data/db/app.sqlite` (5,585 active properties, 15 HCMC wards) — **read-only inspected, untouched** | `VERIFIED` |

---

## 2. Module Completion Matrix (`MODULE_COMPLETION_MATRIX`)

| Module | UI | API | DB | Business Logic | Tests | E2E | Owner Acceptance | Status | Missing Work |
|---|---|---|---|---|---|---|---|---|---|
| **Auth** | Yes | Yes | Yes | Single-user cookie auth | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | Extension Bearer token (deferred to Phase 4) |
| **Dashboard** | Yes | Yes | N/A | Action center & KPIs | Yes | Partial | `REPORTED` | `PARTIALLY_IMPLEMENTED` | Cashflow / Finance / Receivables integration (`WP-DASH-02`) |
| **Property Management** | Yes | Yes | Yes | 12 types, 6 avail, 4 verif, FTS5, history | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | Data Dictionary proposed cols (`price_unit`, `area_measurement_type`) |
| **Source Management** | Yes | Yes | Yes | Source profiles, trust score, normalization | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | Multi-website adapter status config |
| **Excel/CSV Import** | Yes | Yes | Yes | 200-row chunks, Thiên Khôi 29-col, dedup | Yes | Yes | `REPORTED` | `PARTIALLY_IMPLEMENTED` | Multi-sheet, non-row-1 headers, hyperlinks, merged cells (`WP-EXCEL-02A/02B`) |
| **Web Scanner (WP-08)** | Yes | Yes | Yes | Single-URL `generic-html.adapter.ts` only | Yes | Yes | `REPORTED` | `PARTIALLY_IMPLEMENTED` | Website-specific adapters, multi-page scanner (`WP-WEB-01A..01D`) |
| **Property Image Intelligence** | Yes | Yes | Yes | 5-dim permissions, SSRF fetch, 500MB WebP LRU | Yes | Yes | `PARTIALLY_VERIFIED` | `PARTIALLY_IMPLEMENTED` | Merge `01F`, Marketing picker (`01G`), Backfill 5,585 props (`01H`) |
| **Customer CRM** | Yes | Yes | Yes | Profiles, needs, interactions, tasks, viewings | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | Merge `fix/customer-name-location-separation` |
| **Customer Fit Score** | Yes | Yes | N/A | Explainable criteria, missing-data safe | Yes | Partial | `REPORTED` | `IMPLEMENTED_TESTED` | Event-driven reverse matching on new property |
| **Shortlist** | Yes | Yes | Yes | Folders, notes, HCMC location suggestion | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | Merge `fix/customer-name-location-separation` |
| **Viewings** | Yes | Yes | Yes | Appointments + completed viewings | Yes | Partial | `REPORTED` | `IMPLEMENTED_TESTED` | Automated follow-up trigger |
| **Deals** | Yes | Yes | Yes | Pipeline, append-only `deal_history` | Yes | Partial | `REPORTED` | `IMPLEMENTED_TESTED` | Formal UAT sign-off |
| **Commission & Finance** | Yes | Yes | Yes | `rate_bps`, `splitOutVnd`, void receipts, cashflow | Yes | Partial | `NOT_ACCEPTED` | `IMPLEMENTED_TESTED` | **Owner UAT (`WP-11C`)**, **Multi-participant split (`WP-FIN-02`)**, Reconciliation (`WP-FIN-03`) |
| **Marketing Studio** | Modal | Yes | Yes | Deterministic templates (5 platforms × 6 purposes × 10 audiences), QA gates | Yes | Partial | `REPORTED` | `PARTIALLY_IMPLEMENTED` | Centralized Workspace (`WP-MKT-01`), Image Picker (`01G`/`WP-MKT-02`), Calendar/Campaigns (`WP-MKT-04/05`) |
| **Backup / Restore** | Yes | Yes | Yes | Manifest, lock, staged atomic recovery | Yes | Yes | `REPORTED` | `IMPLEMENTED_TESTED` | None critical |
| **Cross-Module Automation** | No | No | No | None (0 event bus/outbox code) | No | No | `NOT_IMPLEMENTED` | `NOT_STARTED` | Event-driven workflow engine (`WP-AUTO-01`) |

---

## 3. Answers to the 20 Executive Questions

1. **Mức hoàn thiện sản phẩm:** Core Brokerage OS (Property, CRM, Shortlist, Deals, Backup) đã vận hành tốt ở mức cục bộ; các trụ cột **Ingestion đa nguồn**, **Image Utilization**, **Marketing Operations**, **Multi-participant Commission**, và **Cross-module Automation** mới ở mức nền tảng hoặc chưa triển khai.
2. **Module thực sự hoàn thiện (code + test):** Auth, Property Management (5,585 BĐS), Source Management, Customer CRM, Customer Fit Score, Shortlist, Backup/Restore.
3. **Module mới chỉ có nền tảng:** Excel/CSV Import (chỉ sheet 1, dòng 1), Web Scanner (chỉ `generic-html.adapter.ts`), Property Image Intelligence (đã có engine nhưng chưa backfill & chưa gắn Marketing), Marketing Studio (chỉ modal template, chưa có workspace/hình ảnh/lịch đăng).
4. **Module có code nhưng chưa nghiệm thu:** Finance & Commission (`WP-11C` — `NOT_ACCEPTED`), `WP-IMAGE-01F` (chờ merge PR), `fix/customer-name-location-separation` (chờ merge PR).
5. **Hình ảnh sử dụng được đến đâu:** Đã có schema 5 chiều quyền, fetch chống SSRF, cache WebP 500MB, gallery UI và `WP-IMAGE-01F` cho cột URL Excel/CSV.
6. **Vì sao người dùng có thể chưa thấy ảnh:** (a) Mọi ảnh phát hiện từ nguồn ngoài mặc định `PERMISSION_REQUIRED` / `NOT_ALLOWED` (fail-closed đúng thiết kế); (b) 5,585 BĐS hiện tại chưa có quy trình backfill ảnh (`WP-IMAGE-01H`); (c) Marketing Studio chưa có bộ chọn ảnh đã cấp quyền (`WP-IMAGE-01G`).
7. **Excel/CSV đã đáp ứng thực tế chưa:** Chưa hoàn toàn — chỉ hỗ trợ sheet 1, header dòng 1, báo lỗi cứng khi header trống/trùng, mất hyperlink, bỏ qua merged cells và ảnh nhúng.
8. **Web Scanner đã hỗ trợ nhiều website chưa:** **Chưa** — chỉ có `generic-html.adapter.ts` fallback.
9. **Marketing đã làm được gì:** Sinh nội dung theo template xác định (`DETERMINISTIC_TEMPLATE`) cho 5 nền tảng, 6 mục đích, 10 nhóm khách, có QA kiểm tra pháp lý/dữ kiện và lưu `marketing_drafts`.
10. **Marketing còn thiếu gì:** Workspace tập trung, bộ chọn ảnh có kiểm tra `commercialReusePermission`, lịch nội dung/chiến dịch, và theo dõi hiệu quả thủ công.
11. **Hoa hồng đã tính và thu được chưa:** **Đã có** (`rate_bps` 0–10000, `expectedGrossVnd`, `splitOutVnd` tổng, thu từng phần, void/reversal không hard-delete).
12. **Chia hoa hồng nhiều người đã có chưa:** **Chưa** — hiện chỉ có 1 cột tổng `split_out_vnd`, chưa có bảng `commission_participants` / phân bổ chi tiết theo từng người (VD: A 50tr, B 30tr, C 20tr) và trạng thái thanh toán từng người.
13. **Finance có thể nghiệm thu chưa:** Có thể tiến hành **UAT nghiệm thu `WP-11C`** với giới hạn đã biết (chưa có chia nhiều người & chưa gắn Dashboard Cashflow).
14. **Dashboard dòng tiền đã hoàn thiện chưa:** **Chưa** — `dashboard.service.ts` chưa kết nối `finance.service.ts` (`WP-DASH-02`).
15. **Automation xuyên module đã có chưa:** **Chưa** — chưa có event bus/outbox; mọi thao tác hiện là đồng bộ theo từng nút bấm.
16. **Technical debt & lỗi quan trọng:** 2 nhánh chưa merge (`WP-IMAGE-01F`, `fix/customer-name-location-separation`), thư mục rác `node_modules.corrupted*`, thiếu multi-participant commission, thiếu Dashboard Cashflow, tài liệu lỗi thời.
17. **Tài liệu sai / lỗi thời (`DOCUMENTATION_RECONCILIATION`):** `README.md` và `CONTINUOUS_MVP_COMPLETION_TRACKER.md` đã được đồng bộ trong `WP-GOV-02`.
18. **Cần làm gì tiếp theo:** (1) Merge 2 PR đang mở (`WP-IMAGE-01F` & `fix/customer-name-location-separation`); (2) UAT `WP-11C`; (3) Triển khai `WP-EXCEL-02A` → `02B` → `WP-WEB-01A..01D` và `WP-IMAGE-01G/01H`.
19. **Thứ tự WP tối ưu:** Xem [MASTER_PRODUCT_ROADMAP.md](MASTER_PRODUCT_ROADMAP.md).
20. **Quyết định chờ Project Owner:** Xem [OPEN_DECISIONS_REGISTER.md](OPEN_DECISIONS_REGISTER.md).

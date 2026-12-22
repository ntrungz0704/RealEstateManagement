# Continuous MVP Completion Tracker — RealEstateManagement

**Last Verified Date:** 2026-12-22  
**Verified `main` / `origin/main` SHA:** `bf2538fd73eae9290157d8397b1cbc8b942a9291` (after `WP-IMAGE-01F` `1acb4b5` & `Customer Name/Location Separation` `bf2538f`)  
**Governance Basis:** `WP-GOV-01` (Approved), `WP-GOV-02`, `WP-GOV-03`, & `WP-GOV-04`

> **Status Model:** `NOT_STARTED` | `PLANNED` | `IN_PROGRESS` | `IMPLEMENTED` | `TESTED` | `READY_FOR_PR` | `PR_OPEN` | `MERGED` | `ACCEPTED` | `ACCEPTED_WITH_LIMITATIONS` | `NOT_ACCEPTED` | `BLOCKED` | `DEFERRED`.  
> **Rule:** `MERGED` ≠ `ACCEPTED`; `TESTED` ≠ `ACCEPTED`.

---

## 1. Module & Work Package Reconciliation Matrix

| Module ID | WP ID | Feature Scope | Impl Status | Test Status | PR / Branch Status | Merge SHA | Acceptance Status | Known Limitations | Dependencies | Next Action |
|---|---|---|---|---|---|---|---|---|---|---|
| AUTH | WP-01 | Single-user local cookie auth | `IMPLEMENTED` | `TESTED` | `MERGED` | `main` | `ACCEPTED` | No MV3 extension Bearer token (deferred) | None | None |
| PROP | WP-02..05 | Property CRUD, 12 types, FTS5, Verification, History | `IMPLEMENTED` | `TESTED` | `MERGED` | `main` | `ACCEPTED` | 6 proposed Data Dictionary cols not yet migrated | AUTH | Future schema WP |
| SRC | WP-02 | Source Profiles & trust score | `IMPLEMENTED` | `TESTED` | `MERGED` | `main` | `ACCEPTED` | No per-adapter site config yet | AUTH | `WP-WEB-01A` |
| CRM | WP-05 | Customer profiles, needs, interactions, tasks | `IMPLEMENTED` | `TESTED` | `MERGED` | `bf2538f` | `ACCEPTED` | None critical (name/location separation merged) | AUTH | None |
| FIT | WP-12 | Customer Fit Score (explainable criteria) | `IMPLEMENTED` | `TESTED` | `MERGED` | `8a346ad` | `ACCEPTED_WITH_LIMITATIONS` | Manual trigger only (no event-driven reverse match) | PROP, CRM | `WP-AUTO-01` |
| SHORTLIST | WP-07 | Shortlist folders, notes, HCMC suggestions | `IMPLEMENTED` | `TESTED` | `MERGED` | `bf2538f` | `ACCEPTED_WITH_LIMITATIONS` | Full HCMC + customer-name separation merged (`bf2538f`) | PROP | None |
| VIEWING / DEAL | WP-11B | Property Viewings & Deal Lifecycle | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #9–#11) | `main` | `ACCEPTED` | No automated follow-up trigger | PROP, CRM | `WP-AUTO-01` |
| BACKUP | WP-09 | Backup/Restore & staged atomic recovery | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #3) | `main` | `ACCEPTED` | None critical | Core | None |
| DASH | WP-06 | Operational Dashboard (`/`) | `IMPLEMENTED` | `TESTED` | `MERGED` | `main` | `ACCEPTED_WITH_LIMITATIONS` | **0 Finance/Cashflow integration** | PROP, CRM | `WP-DASH-02` |
| IMPORT | WP-10B | Thiên Khôi 29-col CSV/XLSX Import | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #5) | `main` | `ACCEPTED_WITH_LIMITATIONS` | Sheet 1 / Row 1 only; hyperlinks lost; no merged cells/embedded images | SRC, PROP | `WP-EXCEL-02A` |
| COLL | WP-08 | Single-URL Collection (`generic-html.adapter.ts`) | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #14) | `main` | `ACCEPTED_WITH_LIMITATIONS` | Generic HTML fallback only; no site-specific adapters | SRC, PROP | `WP-WEB-01A` |
| IMAGE | WP-IMAGE-01A–01E | 5-dim permissions, SSRF fetch, 500MB WebP LRU, Gallery | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #25–#28) | `6e9c95c` | `ACCEPTED_WITH_LIMITATIONS` | Fail-closed defaults; no 5,585-prop backfill; no Marketing picker | PROP, COLL | Merge `01F`, start `01G`/`01H` |
| IMAGE | WP-IMAGE-01F | Excel/CSV explicit `imageUrls` discovery | `IMPLEMENTED` | `TESTED` | `MERGED` | `1acb4b5` | `ACCEPTED_WITH_LIMITATIONS` | Explicit URL column only; `NEW` branch only | IMPORT, IMAGE | Start `01H` / `01G` |
| IMAGE | WP-IMAGE-01G | Marketing Authorized-Image Picker | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Marketing cannot attach authorized images yet | IMAGE, MKT | Authorize implementation |
| IMAGE | WP-IMAGE-01H | Existing Property Image Backfill & Bulk Review | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | 5,585 existing properties have no backfill queue | IMAGE, SRC | Authorize implementation |
| FINANCE | WP-11C | Commission setup, receipts, void/reversal, cashflow | `IMPLEMENTED` | `TESTED` | `MERGED` | `main` | `NOT_ACCEPTED` | **Pending formal Owner UAT**; single aggregate `splitOutVnd` only | DEAL | Run `WP-11C-UAT` |
| FINANCE | WP-FIN-02 | Multi-Participant Commission Allocation | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Cannot split 1 deal across N participants with per-person settlement | `WP-11C-UAT`, `OD-GOV-04` | Authorize after `WP-11C-UAT` |
| FINANCE | WP-FIN-03 | Financial Reconciliation & Reporting | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | No P&L / reconciliation export | `WP-FIN-02` | Plan after `WP-FIN-02` |
| DASH | WP-DASH-02 | Dashboard Cashflow Integration | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Dashboard does not call `FinanceService` | `WP-11C-UAT` | Authorize after `WP-11C-UAT` |
| MKT | WP-13 | Marketing Studio (`DETERMINISTIC_TEMPLATE`, 5 platforms) | `IMPLEMENTED` | `TESTED` | `MERGED` (PR #24) | `de191a4` | `ACCEPTED_WITH_LIMITATIONS` | Modal-only; deterministic template (not AI/LLM); no image picker/calendar | PROP, CRM | `WP-IMAGE-01G`, `WP-MKT-01` |
| MKT | WP-MKT-01..05 | Workspace, Visual Studio, Customer-aware, Calendar, Performance | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Not yet built | `WP-IMAGE-01G` | Phased after `01G` |
| EXCEL | WP-EXCEL-02A / 02B | Workbook Structure Analyzer & Intelligent Mapping | `PLANNED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Spec ready | `WP-GOV-02`, `OD-GOV-02` | Authorize `WP-EXCEL-02A` |
| WEB | WP-WEB-01A–01D | Multi-website Adapter Architecture & Web Scanner | `PLANNED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Spec ready; awaiting top 1–2 sites (`OD-GOV-01`) | `WP-GOV-02`, `OD-GOV-01` | Authorize after `OD-GOV-01` |
| QA | WP-INGEST-03 | Cross-Source Validation & Reliability | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | Depends on Excel + Web Scanner | `WP-EXCEL-02B`, `WP-WEB-01D` | Phase 3 |
| AUTO | WP-AUTO-01..04 | Event-Driven Cross-Module Automation | `NOT_STARTED` | `NOT_STARTED` | None | — | `NOT_ACCEPTED` | 0 event bus/outbox code | `WP-INGEST-03`, `OD-GOV-05` | Phase 3 |
| EXT | WP-EXT-01A–01D | Optional Chromium MV3 Browser Extension | `DEFERRED` | `NOT_STARTED` | None | — | `DEFERRED` | Deferred until Web Scanner real-world gaps are proven | `WP-INGEST-03` | Hold |

---

## 2. Completed Closeout Record (`WP-GOV-04`)
1. **`WP-IMAGE-01F`** (`feat/wp-image-01f-excel-csv-image-discovery`) — `MERGED` into `main` at `1acb4b575a98c6f21664b7f35782c2cfd768b6f4` (branch deleted locally & remotely).
2. **`Customer Name & Location Separation`** (`fix/customer-name-location-separation`) — `MERGED` into `main` at `bf2538fd73eae9290157d8397b1cbc8b942a9291` (branch deleted locally & remotely).

# Continuous MVP Completion Tracker — RealEstateManagement

**Last Verified Date:** 2026-12-20  
**Current `main` SHA:** `d3b4fd5c47fbecd94a871da1dd65053d8297a595`  
**Active Feature Branch:** `fix/wp-08-security-verification` (WP-08 Security + Search/Pagination polish)

## 1. Work Package Completion Matrix

| WP ID | Module / Scope | Status | Merged PR / Branch |
|---|---|---|---|
| WP-01 → WP-05 | Auth, Sources, Property CRUD, Verification, History, NL Search, Customer CRM, Follow-up | **CLOSED — ACCEPTED** | Merged on `main` |
| WP-06 | Operational Dashboard (`/`) | **CLOSED — ACCEPTED** | Merged on `main` |
| WP-07 | Shortlist & Comparison (`/shortlist`) | **CLOSED — ACCEPTED** | Merged on `main` |
| WP-08 | Single-URL Collection MVP (`/collection`, SSRF, Generic HTML Adapter, TQ-01) | **MERGED (PR #14)**; Security Verification (`fix/wp-08-security-verification`) ready for closeout | PR #14 + local `fix/wp-08-security-verification` |
| WP-09 | Backup/Restore Settings UI (`/settings`, Safety Backup, Recovery) | **CLOSED — ACCEPTED** | PR #3 |
| WP-10B | Thiên Khôi 29-col CSV Import Wizard & Chunked Migration | **CLOSED — ACCEPTED** | PR #5 |
| WP-11A | Brokerage Operations & Financial Management Specification | **CLOSED — ACCEPTED** | PR #6 |
| WP-11B (Phases 1–3) | Property Viewing & Deal Lifecycle (DB, API, Frontend, Responsive) | **CLOSED — ACCEPTED** | PR #9, #10, #11 |
| WP-UI-02 / 02R | Unified Enterprise UI & 6-Viewport QA + Full Address Polish | **CLOSED — ACCEPTED** | PR #12, #13 |
| WP-DATA-01 | Canonical Property Data Dictionary & Source Mapping Specification | **CLOSED — ACCEPTED** | PR #15 |
| **Phase 1 & 2 Polish** | Vietnamese Search Normalization + Contiguous Window Pagination (`±4` pages) | **IMPLEMENTED & TESTED** | Local `fix/wp-08-security-verification` |
| **WP-11C** | **Commission Receipts & Brokerage Cashflow Ledger** *(Final Core MVP Module)* | **REMAINING (Awaiting Implementation Authorization)** | Not started |
| WP-DATA-02 | Field-Level Provenance & Source Price History | **POST-MVP / FUTURE** | Not started |
| WP-12 | Listing Drafts & Content Generation | **POST-MVP ROADMAP** | Not started |

## 2. Remaining MVP Work Register
1. **Close out `fix/wp-08-security-verification`** (WP-08 DNS IP pinning, idempotency 409, Vietnamese search normalization, contiguous pagination, 2-level admin address `Phường/Xã` + `Tỉnh/TP`, sequential `BDS-*` sort).
2. **WP-11C — Commission Receipts & Brokerage Cashflow:** Implement `commission_receipts` and `financial_transactions` tables, APIs, UI, and unlock the Dashboard Cashflow section (strictly honoring WP-11A approved decisions: integer VND, deposit reference ≠ commission receipt, no double-counting expenses).
3. **Final MVP E2E Audit & Vietnamese User Guide.**

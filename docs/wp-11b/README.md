# WP-11B — PROPERTY VIEWING & DEAL LIFECYCLE (DISCOVERY & SPECIFICATION)

## 1. Overview & Status
- **Work Package:** WP-11B — Property Viewing & Deal Lifecycle
- **Phase:** `SPECIFICATION CLOSED — ACCEPTED WITH LIMITATIONS` (chưa triển khai code/migration; chờ Project Owner cấp phép WP-11B Implementation riêng)
- **Branch:** `docs/wp-11b-discovery-specification`
- **Verified `main` Baseline SHA:** `a8411b097c53a264c0a28df1ae589f1ec6a06a43`
- **Upstream Dependency:** WP-11A (`CLOSED — ACCEPTED WITH LIMITATIONS`, PR #6)

## 2. Scope
- **In Scope:** Đặc tả đầy đủ Domain Model, Database Schema, API Contract, Frontend UX/UI, Business Rules, Audit/History, Financial Integration Guardrails, Test Strategy, Owner Decisions và Implementation Roadmap cho 2 domain:
  1. **Property Viewing** (`property_viewings`)
  2. **Deal Lifecycle** (`deals` + `deal_history`)
- **Out of Scope (MVP / Deferred):** Triển khai code, database migration, Commission/Cashflow implementation (WP-11C), Structured Customer Requirements (WP-11D), `commission_participants` (`SD-11A-03`), `deal_customers` N:M (`OD-11A-02`), công nợ ngoài hoa hồng (`OD-11A-06`), các KPI chưa định nghĩa (`SD-11A-04`).

## 3. Document Index
1. `01-current-state-audit.md` — Codebase & domain audit thực tế
2. `02-domain-model.md` — Domain model & Mermaid ERD
3. `03-property-viewing-specification.md` — Đặc tả Property Viewing
4. `04-deal-lifecycle-specification.md` — Đặc tả Deal Lifecycle
5. `05-database-specification.md` — SQLite schema, constraints & migration strategy
6. `06-api-specification.md` — REST API contract (`/api/v1/viewings`, `/api/v1/deals`)
7. `07-frontend-ux-specification.md` — UX/UI flows & responsive requirements
8. `08-business-rules-validation.md` — Business rules (Confirmed / Proposed / Open)
9. `09-financial-integration.md` — Guardrails tích hợp WP-11C (rounding & idempotency)
10. `10-test-strategy.md` — Test matrix & edge cases
11. `11-owner-decisions.md` — Các quyết định cần Project Owner phê duyệt (`OD-11B-01`..`OD-11B-08`)
12. `12-risk-register.md` — Risk register & mitigation
13. `13-implementation-roadmap.md` — Thứ tự triển khai đề xuất sau khi được phê duyệt

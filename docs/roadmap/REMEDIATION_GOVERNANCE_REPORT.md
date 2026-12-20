# WP-REM — Git Governance & Owner Decisions Remediation Report

- **Date:** 2026-12-20
- **Base `main` SHA:** `08d297674422059a248557608f08b0cf44e868a9`
- **Finance Module Status:** `NOT ACCEPTED — PENDING WP-11C OWNER ACCEPTANCE`
- **Merge Policy:** Zero branches merged into `main`. Every remediation workstream is isolated on its own pushed feature branch awaiting explicit Project Owner ACCEPT.

## 1. Audit of Unauthorized Merges on `main`

### Commit `41e1d97` (merged `551071f`)
| Change | Classification | Action |
|---|---|---|
| Accent-insensitive Vietnamese search in `property.service.ts` | Valid — retained | Preserved |
| Topbar height, `Ctrl+K` width, 30s polling bell (`Topbar.tsx`) | Valid — retained | Preserved |
| Marketing Post Generator (`MarketingPostModal.tsx`) | Valid — retained | Preserved |
| Removal of PBI-008 `NaturalLanguageSearchBar` | **Regression (P0)** | Remediated in `fix/rem-01-pbi008-search-restoration` (`226568c`) |
| Multi-URL batch scan & `/collection/export-excel` | **Scope violation (OD-08-02)** | Remediated in `fix/rem-03-wp08-single-url-scope` (`f5ab432`) |
| Unprotected PII in `GET /properties/export-excel` | **Privacy violation (OD-DATA-06)** | Remediated in `fix/rem-04-excel-pii-and-remove-scoring` (`7b2ba58`) |
| Self-defined `propertyScoring.ts` & score column | **Unapproved scope (OD-REM-08)** | Removed in `fix/rem-04-excel-pii-and-remove-scoring` (`7b2ba58`) |

### Commit `08d2976` (merged `25462fe` — WP-11C)
| Change | Classification | Action |
|---|---|---|
| `rate_percent` float & asking-price fallback | **Formula violation (OD-REM-02)** | Remediated in `fix/rem-02-wp11c-finance-remediation` (`d1fffc4`) |
| `DELETE /finance/receipts/:id` + `ON DELETE CASCADE` | **Auditability defect (OD-REM-03)** | Replaced with void/reversal + `ON DELETE RESTRICT` (`d1fffc4`) |
| Missing over-receipt & idempotency guards | **Invariant defect (OD-REM-04)** | Enforced inside `BEGIN IMMEDIATE` (`d1fffc4`) |
| LOST/CANCELLED deals included in pending commission | **Domain defect (OD-REM-05)** | Excluded from pending while preserving active receipts (`d1fffc4`) |
| Finance sidebar entry without unaccepted banner | **Governance gap (OD-REM-09)** | Marked `NOT ACCEPTED — PENDING WP-11C OWNER ACCEPTANCE` in `fix/rem-05-finance-status-and-governance` |

## 2. Isolated Remediation Branches (Ready for Project Owner Review)

1. `fix/rem-01-pbi008-search-restoration` — `226568c` — `IMPLEMENTED — READY FOR PROJECT OWNER REVIEW`
2. `fix/rem-02-wp11c-finance-remediation` — `d1fffc4` — `IMPLEMENTED — READY FOR PROJECT OWNER REVIEW`
3. `fix/rem-03-wp08-single-url-scope` — `f5ab432` — `IMPLEMENTED — READY FOR PROJECT OWNER REVIEW`
4. `fix/rem-04-excel-pii-and-remove-scoring` — `7b2ba58` — `IMPLEMENTED — READY FOR PROJECT OWNER REVIEW`
5. `fix/rem-05-finance-status-and-governance` — current branch — `IMPLEMENTED — READY FOR PROJECT OWNER REVIEW`

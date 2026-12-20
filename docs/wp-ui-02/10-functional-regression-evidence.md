# WP-UI-02R — Functional Regression Evidence

## 1. Frontend Automated Regression (`npm.cmd test --workspace=app/frontend`)
- **Result:** `14/14` test files PASS, `42/42` tests PASS (`exit code 0`).
- **Typecheck (`tsc --noEmit`):** PASS (`0` errors).
- **Lint (`eslint src tests`):** PASS (`0` errors).
- **Production Build (`vite build`):** PASS.

## 2. Backend Isolated Regression (`npm.cmd test --workspace=app/backend`)
- **Result:** `28/28` test files PASS, `162 passed | 1 skipped (163)` (`exit code 0`).
- **Skipped Test:** 1 Windows symlink privilege test (`tests/media.security.test.ts` — known limitation `L-02`).
- **Verified Isolated Domains:**
  - Property CRUD, dynamic types, FTS5 & Natural Language Search, 6-group verification, append-only history.
  - Shortlist & PropertyDetail integration.
  - Customer CRM & WP-05 Follow-up (interactions, appointments, tasks).
  - Sources & WP-10B Import presets / OD-10A-02 SKIP safety / duplicate detection.
  - WP-11B Phase 1 & Phase 2 Deal lifecycle transitions, concurrent transition protection, append-only `deal_history`, and PropertyViewing.
  - WP-03 & WP-09 Backup/Restore Safety Backup & crash recovery (on disposable temp DBs).
  - WP-06 Dashboard KPI computation & local-day boundaries.

## 3. Data Safety Confirmation
- `app/backend/data/db/app.sqlite`: `57,204,736` bytes (`12/20/2026 12:53:26 PM`) — **UNMODIFIED**.
- `app/backend/data-backups/pre-nguon1712-import.sqlite`: `385,024` bytes (`12/19/2026 8:08:20 PM`) — **UNMODIFIED**.
- Zero real CSV imports or live DB restores executed.

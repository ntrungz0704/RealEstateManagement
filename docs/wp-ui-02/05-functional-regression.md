# WP-UI-02 — Functional & Visual Regression Report

## 1. Automated Frontend Regression Suite (`vitest run`)
- **Result:** `14/14` test files PASS, `42/42` tests PASS (`exit code 0`).
- **Covered Workflows:**
  - Auth & AppShell navigation (`tests/App.test.tsx` — 5 tests)
  - Global Layout `PageContainer` & `PageHeader` (`tests/layout.test.tsx` — 2 tests)
  - Dashboard KPIs & error isolation (`tests/dashboard.test.tsx` — 2 tests)
  - Property Search, Filter Chips & URL state (`tests/search.properties.test.tsx` — 4 tests)
  - Natural Language Search & FTS5 (`tests/nlSearch.test.tsx` — 4 tests)
  - Property 6-Group Verification (`tests/verification.test.tsx` — 6 tests)
  - Property History (`tests/history.test.tsx` — 2 tests)
  - Shortlist & PropertyDetail integration (`tests/shortlist.test.tsx` — 4 tests)
  - Source Profile CRUD (`tests/source.test.tsx` — 4 tests)
  - Customer CRM (`tests/customers.test.tsx` — 2 tests)
  - Customer Follow-up Tabs (`tests/followup.test.tsx` — 1 test)
  - Import Wizard (`tests/import.test.tsx` — 1 test)
  - WP-11B Deal & Viewing Frontend (`tests/wp11b.phase3.test.tsx` — 3 tests)
  - WP-09 Backup/Restore Settings (`tests/settings.test.tsx` — 2 tests)

## 2. Static & Build Gates
- `npm.cmd run typecheck --workspace=app/frontend`: **PASS** (`0` errors)
- `npm.cmd run lint --workspace=app/frontend`: **PASS** (`0` errors, `0` warnings)
- `npm.cmd run build --workspace=app/frontend`: **PASS** (`vite build` succeeded)

## 3. Data Safety Verification
- Live database `app/backend/data/db/app.sqlite` (`57,204,736` bytes) was **NOT modified**.
- Pre-import backup `app/backend/data-backups/pre-nguon1712-import.sqlite` (`385,024` bytes) was **NOT modified**.
- No real CSV import or restore was executed during WP-UI-02.

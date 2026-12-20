# WP-UI-02R — 6-Viewport Responsive Matrix

**Host-Verified Origin:** `http://localhost:5173`  
**Total Cells Verified:** `60 / 60 PASS` (`scrollDeltaX === 0`, `html/body width <= viewport width`, `0` console errors, `0` HTTP ≥ 400 errors)

| Route | 360×800 | 390×844 | 768×1024 | 1024×768 | 1280×800 | 1440×900 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/properties` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/properties/:id` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/shortlist` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/collection` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/sources` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/customers` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/viewings` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/deals` | PASS | PASS | PASS | PASS | PASS | PASS |
| `/settings` | PASS | PASS | PASS | PASS | PASS | PASS |

## Accessibility Check (`/` & `/properties` at `1280×800`)
- Semantic `<h1>` hierarchy: **PASS**
- Form & filter `aria-label` coverage (`13/13` controls on `/properties`): **PASS**
- Keyboard Tab focus visibility: **PARTIAL PASS** (clear on light/primary buttons; fainter on dark sidebar links — logged as P3 `DEF-UI-06`).

# Image Intelligence User Acceptance Test (`IMAGE_INTELLIGENCE_UAT`)

> **Status:** `READY FOR OWNER UAT` (Agent does NOT self-mark Owner UAT as PASS)

| ID | Scenario | Expected Result | Owner Result |
|---|---|---|---|
| **UAT-IMAGE-01** | Open a Property with 10 valid displayable images | Shows `Xem ảnh (10)` accurately (displayable count only) | `[ ] PENDING` |
| **UAT-IMAGE-02** | Open Property Gallery modal | Full-screen dimmed backdrop, background scroll locked, 10 thumbnails + large preview + next/prev | `[ ] PENDING` |
| **UAT-IMAGE-03** | Re-scan Property from public source URL | Discovers new images without creating duplicates | `[ ] PENDING` |
| **UAT-IMAGE-04** | Property with unreachable or login-gated source (`proptech.thienkhoi.com`) | Routed to `NEEDS_MANUAL_REVIEW` without bypassing login or fabricating images | `[ ] PENDING` |
| **UAT-IMAGE-05** | Open Marketing Studio Image Picker (`GET /api/v1/marketing/properties/:id/eligible-images`) | Returns only local owned media or `VERIFIED_ALLOWED` commercial-reuse images | `[ ] PENDING` |
| **UAT-IMAGE-06** | Attempt to attach unapproved image (`POST /api/v1/marketing/properties/:id/validate-images`) | Rejected with HTTP `403 MARKETING_IMAGE_NOT_AUTHORIZED` | `[ ] PENDING` |
| **UAT-IMAGE-07** | Open Image Coverage metrics (`GET /api/v1/images/coverage`) | Exact DB-backed counts matching `app.sqlite` (0 hardcoded metrics) | `[ ] PENDING` |
| **UAT-IMAGE-08** | Import CSV/XLSX with explicit image URL column (`WP-IMAGE-01F`) | Persists valid HTTPS URLs to `property_images` with `PERMISSION_REQUIRED`/`NOT_ALLOWED` defaults | `[ ] PENDING` |
| **UAT-IMAGE-09** | Run legacy recovery dry-run (`POST /api/v1/images/recovery/batch` with `dryRun: true`) | Zero DB mutations; accurate classification summary | `[ ] PENDING` |
| **UAT-IMAGE-10** | Re-run import or recovery batch | Idempotent — 0 duplicate `property_images` rows created | `[ ] PENDING` |

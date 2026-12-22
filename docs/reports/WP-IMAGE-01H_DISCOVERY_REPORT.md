# WP-IMAGE-01H — Legacy Property Image Recovery Discovery Report

> **Mode:** READ-ONLY DATABASE INVENTORY (`app/backend/data/db/app.sqlite`)  
> **Baseline `main` SHA:** `a07822f1327d7b65df3a2aa65e8fa457c4513f08`  
> **Date:** 2026-12-22

---

## 1. Verified Database Inventory

| Metric | Verified Count | Share |
|---|---:|---:|
| **Total Active Properties (`deleted_at IS NULL`)** | **5,585** | 100.00% |
| **Properties with `source_records`** | **5,584** | 99.98% |
| **Properties with non-empty `source_records.external_url`** | **5,584** | 99.98% |
| **Properties with local `property_media`** | **1** | 0.02% |
| **Properties with `property_images` references** | **0** | 0.00% |
| **Properties currently missing images** | **5,584** | 99.98% |

---

## 2. Source Domain Distribution (Sampled 5,000 `source_records`)

| Domain | Records (Sample 5,000) | Share | Access & Compliance Classification |
|---|---:|---:|---|
| `proptech.thienkhoi.com` | 5,000 | 100.00% | **Authenticated internal broker portal** — requires login; automated headless scraping MUST NOT bypass login/auth. |

---

## 3. Legacy Recovery Potential & Safety Architecture

- **Key Finding:** 99.98% (5,584 / 5,585) of existing properties originate from `proptech.thienkhoi.com` via Thiên Khôi 29-column CSV import. Because the CSV export did not include an image URL column and `proptech.thienkhoi.com` is login-gated:
  - Any URL already embedded in `source_records.raw_payload` is classified as `RECOVERABLE_FROM_EXISTING_URLS` (zero network access).
  - Public, non-auth listing URLs are classified as `RECOVERABLE_FROM_SOURCE` (eligible for bounded, ToS-compliant adapter scanning).
  - Login-gated domains (`proptech.thienkhoi.com`) are classified as `NEEDS_MANUAL_REVIEW` (`AUTH_REQUIRED`) — never bypassed.
- **Safety Gate:** Bulk writes to production `app/backend/data/db/app.sqlite` remain **disabled by default** (`dryRun: true`) and require separate Project Owner approval after dry-run manifest review.

---

## 4. Acceptance Criteria for `WP-IMAGE-01H`
1. `ImageRecoveryService.getCoverageMetrics()` returns real DB-backed coverage & domain breakdown (0 hardcoded values).
2. `ImageRecoveryService.analyzeLegacyInventory()` classifies properties accurately in read-only dry-run mode without mutating DB.
3. `ImageRecoveryService.recoverBatch()` supports bounded concurrency, idempotency, failure isolation, `dryRun: true` default, fail-closed `PERMISSION_REQUIRED` / `NOT_ALLOWED` defaults, and refuses to bypass login-gated domains.
4. All unit + integration tests pass on isolated SQLite DB (`tsc --noEmit` exit `0`).

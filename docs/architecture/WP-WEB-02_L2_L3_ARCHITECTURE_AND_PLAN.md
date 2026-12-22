# WP-WEB-02 (L2) & WP-WEB-03 (L3) — Architecture Audit & Work Package Plan

**Status:** Planning & Architecture Only — **NOT YET IMPLEMENTED** (Awaiting Project Owner Approval after PR #32 merge).

---

## 1. Current Architecture Audit (Post-PR #32)
- **Confirmed Facts:**
  - Extension Manifest V3 (`app/extension/`) supports L1 single-listing extraction (`nhatot.com`, `nha.chotot.com`, `batdongsan.com.vn`), Bearer session auth (`chrome.storage.session`), TQ-01 duplicate check, `confirm-create` / `confirm-link`, and fail-closed image policy (`PERMISSION_REQUIRED`).
  - Backend `/api/v1/collection/export-xlsx` generates a 4-sheet `.xlsx` workbook (`Properties`, `Images`, `Source Evidence`, `Import Instructions`) with formula-injection sanitization, round-trip verified with `/collection/import` (`ImportService.executeImport`).
  - Excel parser (`import.parser.ts`) supports multi-sheet selection, non-first-row header detection, and unaccented Vietnamese aliases.

## 2. WP-WEB-02 — L2 Listing Page Extraction (Design)
- **Goal:** User opens a search/listing results page (grid/list of property cards, like `scandata.mp4`) and clicks **Quét danh sách trang này** to extract all currently rendered cards (bounded default max **20 listings/click**).
- **Flow:** `Open Listing Page → User Click → Extract Bounded Cards (max 20) → Deduplicate Cards in Batch → Preview & Checkbox Selection → Export .xlsx OR Submit Selected to Canonical Ingestion (TQ-01 + Human Review)`
- **Card Fields:** `sourceListingId`, `sourceUrl` (relative URL normalized to HTTPS), `title`, `addressRaw`, `priceRaw`, `areaRaw`, `propertyTypeRaw`, `transactionTypeRaw`, `floors/frontage` (if present), `posterInfo` (if permitted), `imageUrls` (fail-closed `PERMISSION_REQUIRED`).
- **Constraints:** User-triggered only; no auto-pagination; no infinite scroll; no opening multiple tabs; partial success isolation (1 bad card never fails the batch); no CAPTCHA/Cloudflare bypass.
- **Excel Export Compatibility:** Extend `POST /api/v1/collection/export-xlsx` to accept `items: ScanExportPayload[]` (array of listings) so L2 exports all selected cards into 1 unified 4-sheet `.xlsx` file ready for `/collection/import`.

## 3. WP-WEB-03 — L3 Controlled Multi-Page Collection (Roadmap Only)
- **Flow:** `Choose Source → Configure Scope (max pages, max listings, safe delay 2–5s) → Start → Collect Page → Progress Indicator → Pause / Resume / Stop → Checkpoint Persistence → Export Single .xlsx`
- **Safety:** Immediate stop on CAPTCHA/Cloudflare/HTTP 429/403; cross-page deduplication by `sourceListingId` / `sourceUrl`; retry failed items; no stealth/proxy/fingerprint spoofing; no unbounded background crawling.

## 4. Work Package Breakdown & Owner Decisions Required
1. **WP-WEB-02 (L2 Listing Page Extraction + Multi-Row `.xlsx` Export):** Priority P0, Complexity M, Dependencies: PR #32 merged.
2. **WP-WEB-03 (L3 Controlled Multi-Page Collection):** Priority P1, Complexity L, Dependencies: WP-WEB-02 accepted.

**Owner Decisions Needed to Start WP-WEB-02:**
- **OD-L2-01:** Approve implementing **WP-WEB-02 (L2 Listing Page Extraction + Multi-Row `.xlsx` Export)** on a new branch `feat/wp-web-02-l2-listing-page-extraction` from merged `main`?
- **OD-L2-02:** Confirm default L2 batch cap = **20 listings per click** (configurable up to 50 on-page cards)?

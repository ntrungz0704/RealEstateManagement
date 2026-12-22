# WP-WEB-02 — L2 Listing Page Extraction Design & L3 Roadmap (DESIGN ONLY)

**Status:** Design Only — NOT implemented in PR #32. Implementation requires PR #32 merge (`OD-WEB02-02`) and explicit Project Owner approval.

## 1. L2 — Listing Page Extraction Flow
`Open Search/Listing Page → Detect Listing Cards (bounded max 20 items) → Preview & Select Items → Canonical Ingestion (per-item) → TQ-01 Duplicate Review → Explicit Human Confirm`

- **Constraints:** User-triggered only; default cap **20 cards/batch**; no auto-pagination; no infinite scroll; no background tab opening; per-item failure isolation (1 bad card never breaks the batch); zero auto-create / auto-overwrite.
- **Adapter Reuse:** Reuse `BatdongsanAdapter` & `NhaTotAdapter` field normalizers; add dedicated `extractListingCards(document)` returning bounded `{ sourceListingId, sourceUrl, title, priceRaw, areaRaw, addressRaw, thumbnailUrl }[]`.
- **Batch Deduplication:** Deduplicate by canonical `sourceUrl` / `sourceListingId` before sending to backend; each selected item runs through existing `POST /api/v1/collection/extension-ingest` + TQ-01.

## 2. L3 — Controlled Bulk Collection (Roadmap Only)
Future phase after L1 + L2 stabilize: user-defined page/item limits, explicit pause/resume, progress monitor, safe failed-row retry, rate limiting, and full audit trail. Never a background whole-site crawler.

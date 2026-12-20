# WP-08 — Collection / Crawler MVP Implementation Documentation

**Branch:** `feat/wp-08-collection-crawler-mvp`  
**Base `main` SHA:** `515acbe5f0720bd6506328b3812ccc98ec8d0326`  
**Date:** 2026-12-20

## 1. Architecture Overview
WP-08 implements a secure, single-URL property collection pipeline integrated into the existing Modular Monolith:

`URL Input → Secure Backend Fetch (SSRF-safe) → Adapter Registry (Generic HTML Adapter) → Normalization → TQ-01 Duplicate Check → Mandatory Human Review → Confirm Create / Confirm Link → Transactional Persistence`

- **Zero Schema / Migration Changes:** Reuses existing `properties`, `property_locations`, `property_history`, `property_sources`, and `source_records` tables.
- **No Frontend Direct Fetching:** All remote HTTP requests execute strictly through the backend (`POST /api/v1/collection/scan`).

## 2. Adapter Architecture (OD-08-01)
- **`AdapterRegistry` (`app/backend/src/modules/collection/adapter.interface.ts`):** Resolves site-specific adapters via `canHandle(url)` and falls back to `GenericHtmlAdapter`. Future site adapters can be registered without modifying `CollectionService`.
- **`GenericHtmlAdapter` (`app/backend/src/modules/collection/generic-html.adapter.ts`):** Extracts structured fields strictly from static HTML (zero JavaScript execution) via JSON-LD, Open Graph, meta tags, semantic HTML (`h1`, `title`), and controlled Vietnamese unit patterns (`tỷ`, `triệu`, `m²`). Every field carries provenance (`method` + `sourceLocation`). Missing fields remain `null` (never fabricated).
- **No Automatic Image Download (OD-08-04):** Image URLs are extracted as metadata only; zero remote images are downloaded to local storage.

## 3. URL Security Policy & SSRF Mitigation
Implemented in `app/backend/src/modules/collection/url-security.ts`:
- **Protocol & Credentials:** Strictly `http:` / `https:`; rejects `file:`, `ftp:`, `javascript:`, and URLs with `username`/`password`.
- **Host & IP Blocking:** Blocks `localhost`, `*.localhost`, `*.local`, `*.internal`, `metadata.google.internal`, IPv4 loopback/private/link-local/CGNAT/multicast/reserved (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, etc.), IPv6 loopback/ULA/link-local/multicast (`::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`), and IPv4-mapped IPv6 (`::ffff:*`).
- **DNS Validation & Socket-Level IP Pinning:** Resolves DNS (`all: true`) before connecting, rejects if ANY resolved IP is private/internal (blocking mixed public+private DNS), and pins the exact pre-validated IP at socket connection time via custom `lookup` on Node `http.request`/`https.request` while preserving `Host` header, TLS SNI (`servername`), and `rejectUnauthorized: true`.
- **Redirect, Timeout, Size & Content-Type:** Manual redirect handling with full SSRF re-validation on every hop, redirect loop detection, max 5 redirects, 10s timeout, strict `text/html` / `application/xhtml+xml` check, URL max length 2048 chars, and streaming 2 MB body cap.
- **Idempotency Conflict Protection:** Reusing the same `idempotencyKey` with a different payload returns `409 Conflict (IDEMPOTENCY_KEY_CONFLICT)` via SHA-256 payload hashing.
- **Browser QA (6 Viewports):** Verified `/collection` across `360×800`, `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900` — 6/6 PASS, 0 horizontal overflow, 0 console errors.

## 4. Duplicate Detection (OD-08-05 — TQ-01) & Persistence
- Reuses `DuplicateService.evaluate()` directly.
- **HIGH / MEDIUM / LOW:** Never auto-merges or auto-overwrites. Presents candidate Property for human review.
- **Confirm Create (`POST /api/v1/collection/confirm-create`):** Atomically creates `properties` + `property_locations` + `property_history` + `source_records` inside `withDbTransaction`, with `idempotencyKey` replay protection.
- **Confirm Link (`POST /api/v1/collection/confirm-link`):** Verifies target Property exists and is not soft-deleted, creates `source_records` provenance only, and **never mutates existing Property fields**.

## 5. Legal & Technical Limitations
- Publicly accessible URLs do not automatically grant legal rights to scrape or republish third-party content; users must respect source website Terms of Service.
- Client-rendered (SPA) websites or sites protected by CAPTCHA/login/anti-bot walls are intentionally not bypassed and will return a clear error or partial extraction for manual completion.
- Out of scope: Bulk URL crawling, scheduled crawling, background workers, headless browsers, automatic image download, paid AI extraction, WP-11C, WP-12.

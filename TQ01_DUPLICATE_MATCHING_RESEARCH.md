# TQ-01 — Duplicate Detection Threshold & Matching Policy Research

## 1. Existing Constraints (`OQ-07` / `TQ-01`)
- **3-tier outcome:** `HIGH` (auto-merge eligible), `MEDIUM` (pending user review), `LOW` (keep separate).
- **Multi-field requirement:** Price must never be the sole duplicate criterion.
- **Data integrity:** Preserve all `SourceRecord`s, maintain merge history, support **Undo Merge**, and never overwrite verified `Property` fields with unverified crawler/import data.

## 2. Candidate Matching Signals
- **Strong identity signals:** `externalUrl` (exact match), normalized `addressLine + district` (Unicode NFD/diacritic-stripped).
- **Hard conflict gates:** `transactionType` (`SALE` vs `RENT`), `propertyTypeCode`, `district` mismatch, or `areaSqm` difference > 15% immediately force `LOW` (`NOT_DUPLICATE`).
- **Supporting signals:** `areaSqm` within 3% (+25), `priceVnd` within 10% (+15), `title` token Jaccard overlap >= 0.4 (+15).

## 3. Recommended Policy & Proposed Thresholds
- **HIGH (`DUPLICATE` -> `AUTO_MERGED`):** `score >= 80` **AND** (`exact_url` OR (`exact_address` AND `area_match`)).
  - *Rationale:* Prevents false-positive auto-merges when address is incomplete or area differs (e.g., different units in the same building).
- **MEDIUM (`POSSIBLE_DUPLICATE` -> `PENDING_REVIEW`):** `45 <= score < 80` (e.g., matching street address with missing area/price, or matching district + area + price with missing street address).
- **LOW (`NOT_DUPLICATE` -> `NEW`):** `score < 45` or any hard conflict gate triggered.

## 4. Synthetic Dataset & Evaluation Results
- Script: `research/tq01/evaluate_tq01.mjs` (10 deterministic synthetic pairs, zero external dependencies, no real data).
- **Result:** **10/10** pairs matched expected labels (`PAIR-01`..`PAIR-10`), **0** false-positive auto-merges, **0** false negatives.

## 5. Known Limitations
- Synthetic evaluation does not prove production accuracy on noisy real-world listings (e.g., apartment unit codes embedded only in free-text titles without area differences).
- Thresholds (`80` / `45`, `3%` area, `10%` price) require Project Owner approval before PBI-010 implementation.

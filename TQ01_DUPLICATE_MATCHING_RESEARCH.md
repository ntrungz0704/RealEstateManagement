# TQ-01 — Duplicate Detection Threshold & Matching Policy Research (Validated)

## 1. Existing Constraints (`OQ-07` / `TQ-01`)
- **3-tier outcome:** `HIGH` (auto-merge eligible), `MEDIUM` (pending user review), `LOW` (keep separate).
- **Multi-field requirement:** Price must never be the sole duplicate criterion.
- **Data integrity:** Preserve all `SourceRecord`s, maintain merge history, support **Undo Merge**, and never overwrite verified `Property` fields with unverified crawler/import data.

## 2. Hard-Conflict Policy Analysis
- `transactionType` (`SALE` vs `RENT`): Confirmed identity contradiction -> forces `LOW`.
- `propertyTypeCode` mismatch: Confirmed identity contradiction -> forces `LOW`.
- `APARTMENT` unit token mismatch (`A12.05` vs `B12.05`): Confirmed unit contradiction -> forces `LOW`.
- `addressLine` mismatch (when both present and normalized): Confirmed street/house-number contradiction -> forces `LOW`.
- `district` mismatch: Checked against `HISTORICAL_BOUNDARY_MAP` (`Quận 2`/`Quận 9` -> `TP. Thủ Đức`). Unmapped mismatches force `LOW`; historical boundary matches downgrade `HIGH` to `MEDIUM` (`PENDING_REVIEW`) for human confirmation.
- `areaSqm` mismatch > 15% (when both valid `> 0`): Forces `LOW`.

## 3. Scoring Specification & Thresholds
- `exact_url` (normalized origin + pathname, ignoring query/trailing slash): **+100**
- `exact_address` (NFD/diacritic-stripped): **+45** (or `same_district`: **+15**)
- `area_match` (`<= 3%` difference): **+25**
- `price_near` (`<= 10%` difference): **+15**
- `title_overlap` (Jaccard >= 0.4): **+15**
- **Decision boundaries:**
  - **HIGH (`DUPLICATE`):** `!historicalBoundaryMatch && score >= 80 && (exact_url || (district_present && exact_address && area_match))`
  - **MEDIUM (`POSSIBLE_DUPLICATE`):** `45 <= score < 80`
  - **LOW (`NOT_DUPLICATE`):** `score < 45` or any hard conflict

## 4. Evaluation Results (42 Synthetic Pairs)
- **Exact label matches:** `42/42`
- **Confusion Matrix:**
  - `DUPLICATE`: 16/16 (`DUPLICATE`)
  - `POSSIBLE_DUPLICATE`: 7/7 (`POSSIBLE_DUPLICATE`)
  - `NOT_DUPLICATE`: 19/19 (`NOT_DUPLICATE`)
- **HIGH Auto-Merge Precision:** `1.0000`
- **Duplicate Recall:** `1.0000`
- **False-Positive Auto-Merges:** `0`
- **False Negatives:** `0`

## 5. Known Limitations
- Synthetic evaluation does not prove production accuracy on noisy real-world listings.
- Thresholds require Project Owner approval before PBI-010 implementation.

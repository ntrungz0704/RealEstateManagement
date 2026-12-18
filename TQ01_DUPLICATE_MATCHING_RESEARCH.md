# TQ-01 — Final Duplicate Detection Threshold & Matching Policy Research

## 1. Historical Administrative Boundary Policy
- **Parent–child mapping only:** `HISTORICAL_PARENT_MAP` maps `Quận 2 -> TP. Thủ Đức` and `Quận 9 -> TP. Thủ Đức`.
- **Distinct former districts:** `Quận 2` vs `Quận 9` are **never** collapsed into one identity (`NOT_DUPLICATE` / `LOW`).
- **Downgrade rule:** Parent–child boundary matches (`Quận 2` vs `TP. Thủ Đức`) are downgraded from `HIGH` to `MEDIUM` (`PENDING_REVIEW`) for human confirmation.

## 2. URL Identity vs Property Identity
- `exact_url` (normalized origin + pathname, ignoring query params and trailing slashes) adds `+100` score, but **never** overrides hard-conflict gates (`transactionType`, `propertyTypeCode`, `APARTMENT` unit token, `addressLine` contradiction, `areaSqm > 15%`).
- Different domains with identical paths do not match `exact_url`.

## 3. Address Conflict Policy
- `EXACT` (+45): Normalized addresses match identically.
- `PROBABLE` (+30): Street abbreviation (`Đ.` vs `Đường`), ward/district appended, or missing house number. Never `HIGH` without `EXACT`.
- `CONTRADICTION` (Hard `LOW`): Different house numbers or different street names.
- `INSUFFICIENT` (Fallback to `same_district` +15): Missing address on one or both sides.

## 4. Evaluation Results (56 Synthetic Pairs)
- **Exact `(decision + tier)` matches:** `54/56`
- **Confusion Matrix (rows=expected, cols=actual):**
  - `DUPLICATE`: `17 DUPLICATE`, `0 POSSIBLE_DUPLICATE`, `0 NOT_DUPLICATE`
  - `POSSIBLE_DUPLICATE`: `0 DUPLICATE`, `12 POSSIBLE_DUPLICATE`, `1 NOT_DUPLICATE`
  - `NOT_DUPLICATE`: `0 DUPLICATE`, `1 POSSIBLE_DUPLICATE`, `25 NOT_DUPLICATE`
- **Metrics:**
  - `autoMergePrecision`: `1.0000` (`17 / 17`)
  - `autoMergeRecall`: `1.0000` (`17 / 17`)
  - `duplicateDetectionRecall` (`HIGH + MEDIUM`): `0.9667` (`29 / 30`)
  - `falsePositiveAutoMerges`: `0`
  - `falseNegativesAutoMerge`: `0`
  - `falseNegativesDuplicateDetection`: `1`

## 5. Known Limitations
- Synthetic evaluation does not establish real-world production precision or recall.
- Thresholds (`80` / `45`, `3%` area, `10%` price) remain pending Project Owner approval before PBI-010 implementation.

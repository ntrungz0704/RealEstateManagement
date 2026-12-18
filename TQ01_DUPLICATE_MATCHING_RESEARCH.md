# TQ-01 — Final Duplicate Detection Threshold & Matching Policy Research

> **Status:** **NOT APPROVED** — Pending explicit Project Owner approval before PBI-010 implementation. Synthetic evaluation does not establish real-world production precision or recall.

## 1. Final Proposed Matching Formula
- **URL (`exact_url`):** `+35` (listing identity signal only; **never** independently authorizes `HIGH`).
- **Address (`classifyAddress`):** `EXACT` (`+45`), `PARTIAL` (`+30`), `UNKNOWN` (`0`), `CONFLICT` (Hard `LOW`). Conservative deterministic parser extracts house number, street, ward, district, and province/city regardless of comma ordering, and detects structured-vs-embedded geographic conflicts. No arbitrary `.includes()` substring matching.
- **District:** `same_district` (`+15`). Historical parent–child (`Quận 2`/`Quận 9` <-> `TP. Thủ Đức`) downgrades `HIGH` to `MEDIUM`; `Quận 2` vs `Quận 9` is Hard `LOW`.
- **Area:** `<= 3%` (`+25`), `> 3% && <= 15%` (`0`), `> 15%` (`-25` penalty; prevents `HIGH` without forcing `LOW` alone).
- **Price:** `<= 10%` (`+15`).
- **Title Jaccard >= 0.4:** (`+15`).

## 2. Tier & Missing-Data Policy
- **HIGH (`DUPLICATE` -> `AUTO_MERGED`):** `!ambiguousFloor && score >= 80 && hasIndependentIdentity`, where `hasIndependentIdentity` requires valid matching `transactionType`, valid matching canonical `propertyTypeCode`, both structured `province`s present, equal, and recognized by `VALID_PROVINCES` (`tp hcm`, `ha noi`), no structured-versus-embedded `province` or `district` conflict, both structured `district`s present, equal, and non-historical, `addrStatus === "EXACT"`, no `unrecognizedSegments` (`!hasUnrecognized`), no conflicting `duplicateComponents`, and compatible valid `areaMeasurementType` with `areaSqm` diff `<= 3%`. **`exact_url` (+35) never independently authorizes `HIGH`.**
- **MEDIUM (`POSSIBLE_DUPLICATE` -> `PENDING_REVIEW`):** `45 <= score < 80` (or missing/ambiguous fields that prevent `HIGH`).
- **LOW (`NOT_DUPLICATE` -> `NEW`):** `score < 45` or confirmed contradiction (`SALE` vs `RENT`, `propertyTypeCode` mismatch, `APARTMENT` unit token mismatch, `province` conflict including structured-vs-embedded `province` conflict, `addressLine` `CONFLICT`, unmapped `district` mismatch including structured-vs-embedded `district` conflict, or malformed record).
- **Missing/Invalid Data:** Treated as `MISSING_OR_UNKNOWN` (never a hard conflict).

## 3. Evaluation Results (117 Synthetic Pairs)
- **Exact `(decision + tier)` matches:** `117/117` (`DUPLICATE: 28/28`, `POSSIBLE_DUPLICATE: 45/45`, `NOT_DUPLICATE: 44/44`)
- **HIGH Gate Requirements (Fail-Closed):** `transactionType` match, canonical `propertyTypeCode` match, structured `province` present, equal, and recognized by `VALID_PROVINCES` (`tp hcm`, `ha noi`), no structured-vs-embedded `province` or `district` conflict, structured `district` present, equal & non-historical, `addrStatus === "EXACT"`, no `unrecognizedSegments` (`!hasUnrecognized`), no conflicting `duplicateComponents`, compatible `areaMeasurementType`, area diff `<= 3%`, `score >= 80`, `!ambiguousFloor`, and `exact_url` never independently authorizes `HIGH`.
- **Province Coverage Limitation:** `PROVINCE_ALIASES` / `VALID_PROVINCES` currently recognize only `tp hcm` and `ha noi`. Other legitimate Vietnamese provinces/cities cannot satisfy `HIGH` and remain `MEDIUM` (`POSSIBLE_DUPLICATE`) when evidence is otherwise compatible.
- **Unknown Administrative Components:** Unrecognized segments are preserved in `unrecognizedSegments` (never assigned to `ward`), preventing `EXACT`/`HIGH`. Conflicting duplicate administrative components set `duplicateComponents: true` (`CONFLICT`).
- **Confusion Matrix:** `DUPLICATE` `28/28`, `POSSIBLE_DUPLICATE` `45/45`, `NOT_DUPLICATE` `44/44`
- **Safety & Diagnostic Metrics:** `autoMergePrecision: 1`, `autoMergeRecall: 1`, `duplicateDetectionPrecision: 1`, `duplicateDetectionRecall: 1`, `falsePositiveAutoMerges: 0`, `falseNegativesAutoMerge: 0`, `falseNegativesDuplicateDetection: 0`.

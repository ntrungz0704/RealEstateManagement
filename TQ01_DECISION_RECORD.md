# TQ-01 Decision Record

## 1. Recommended Policy
Adopt the deterministic **Hard-Gate + Weighted Multi-Signal Policy** documented in `TQ01_DUPLICATE_MATCHING_RESEARCH.md`:
- **HIGH (Auto-Merge):** `score >= 80` with `exact_url` OR (`exact_address` + `area_match <= 3%`).
- **MEDIUM (Pending Review):** `45 <= score < 80`.
- **LOW (Separate):** `score < 45` or any hard conflict (`transactionType`, `propertyTypeCode`, `district`, `areaSqm > 15%`).

## 2. Decisions Requiring Project Owner Approval
1. Approve `HIGH >= 80` (with mandatory `exact_url` or `exact_address + area_match`) for automatic merge in PBI-010.
2. Approve `MEDIUM >= 45` for `PENDING_REVIEW` queue.
3. Approve hard-conflict gates (`SALE/RENT`, `propertyTypeCode`, `district`, `area > 15%`).

## 3. PBI-010 Readiness Verdict
**READY FOR PBI-010 DESIGN / IMPLEMENTATION UPON PROJECT OWNER APPROVAL OF TQ-01.**

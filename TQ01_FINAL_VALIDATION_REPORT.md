# TQ-01 Final Validation Report (Semantic Hardening)

## 1. Overall Result
**PASS WITH LIMITATIONS — READY FOR PROJECT OWNER POLICY APPROVAL** (`TQ-01 POLICY STATUS: NOT APPROVED — AWAITING PROJECT OWNER SIGN-OFF.`)

## 2. Git Evidence
- **Base branch:** `research/tq-01-final-address-doc-consistency` (`fed98dfc115f074d718ab2a6dd3f17676a09d397`)
- **Target branch:** `research/tq-01-final-address-parser-implementation`
- **CI:** `NO CI RUN AVAILABLE` (local validation executed).
- **Scope Confirmation:** No production source code, database schema, migration, PBI-010 implementation, `main` branch, merge, or deployment was modified.

## 3. Remediation Summary
- **R1 (Area Enum Validation):** Added `VALID_AREA_MEASUREMENT_TYPES` (`LAND`, `FLOOR`, `GROSS`, `NET`) and `normalizeAreaMeasurementType()`; identical invalid enums (`INVALID_TYPE` vs `INVALID_TYPE`) are never compatible.
- **R2 (Province/City & Address Hardening):** Added `normProvince()` and `PROVINCE_ALIASES`; province conflicts force `LOW`.
- **R3 (Strict HIGH Gate):** `hasIndependentIdentity` enforces valid matching `transactionType`, canonical `propertyTypeCode`, non-conflicting `province`, equal non-historical `district`, `EXACT` address, and compatible `areaMeasurementType` within `3%`.

## 4. Validation Evidence (112 Synthetic Pairs)
- **Clean run (`node research/tq01/evaluate_tq01.mjs`, exit code `0`):** `112/112` exact `(decision + tier)` matches (`DUPLICATE: 29/29`, `POSSIBLE_DUPLICATE: 42/42`, `NOT_DUPLICATE: 41/41`), `autoMergePrecision: 1`, `autoMergeRecall: 1`, `duplicateDetectionPrecision: 1`, `duplicateDetectionRecall: 1`, `falsePositiveAutoMerges: 0`, `falseNegativesAutoMerge: 0`, `falseNegativesDuplicateDetection: 0`.
- **Negative self-tests:** All 5 (`--inject-decision-mismatch`, `--inject-tier-mismatch`, `--inject-expected-corruption`, `--inject-duplicate-id`, `--inject-missing-expected`) exited with code `1`.

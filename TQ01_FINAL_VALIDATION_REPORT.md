# TQ-01 Final Validation Report (Semantic Hardening)

## 1. Overall Result
**PASS WITH LIMITATIONS — READY FOR PROJECT OWNER POLICY APPROVAL** (`TQ-01 POLICY STATUS: NOT APPROVED — AWAITING PROJECT OWNER SIGN-OFF.`)

## 2. Git Evidence
- **Base branch:** `research/tq-01-final-address-parser-implementation` (`d1e9b49564853e8400fcac1fc52c9a0c37d09555`)
- **Target branch:** `research/tq-01-final-parser-safety-closure`
- **CI:** `NO CI RUN AVAILABLE` (local validation executed).
- **Scope Confirmation:** No production source code, database schema, migration, PBI-010 implementation, `main` branch, merge, or deployment was modified.

## 3. Remediation Summary
- **R1 (Area Enum Validation):** Added `VALID_AREA_MEASUREMENT_TYPES` (`LAND`, `FLOOR`, `GROSS`, `NET`) and `normalizeAreaMeasurementType()`; identical invalid enums (`INVALID_TYPE` vs `INVALID_TYPE`) are never compatible.
- **R2 (Province/City & Address Hardening):** Added `normProvince()` and `PROVINCE_ALIASES`; province conflicts force `LOW`.
- **R3 (Strict HIGH Gate):** `hasIndependentIdentity` enforces valid matching `transactionType`, canonical `propertyTypeCode`, non-conflicting `province`, equal non-historical `district`, `EXACT` address, and compatible `areaMeasurementType` within `3%`.

## 4. Validation Evidence (117 Synthetic Pairs)
- **Clean run (`node research/tq01/evaluate_tq01.mjs`, exit code `0`):** `117/117` exact `(decision + tier)` matches (`DUPLICATE: 28/28`, `POSSIBLE_DUPLICATE: 45/45`, `NOT_DUPLICATE: 44/44`), `autoMergePrecision: 1`, `autoMergeRecall: 1`, `duplicateDetectionPrecision: 1`, `duplicateDetectionRecall: 1`, `falsePositiveAutoMerges: 0`, `falseNegativesAutoMerge: 0`, `falseNegativesDuplicateDetection: 0`.
- **Parser unit tests (`node research/tq01/parser.test.mjs`, exit code `0`):** All assertions passed.
- **Negative self-tests:** All 5 (`--inject-decision-mismatch`, `--inject-tier-mismatch`, `--inject-expected-corruption`, `--inject-duplicate-id`, `--inject-missing-expected`) exited with code `1`.

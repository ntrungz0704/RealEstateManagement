# TQ-01 Final Policy Gate & Documentation Closure Report

## 1. Overall Result
**PASS WITH LIMITATIONS — READY FOR PROJECT OWNER POLICY APPROVAL** (`TQ-01 POLICY STATUS: NOT APPROVED — AWAITING PROJECT OWNER SIGN-OFF.`)

## 2. Git Evidence
- **Base branch:** `research/tq-01-final-documentation-consistency` (`9d64e6c99d89b1a58090a20cef67a53d5c65155f`)
- **Target branch:** `research/tq-01-final-documentation-consistency-remediation`
- **Key changes (R4):** Enforced `VALID_PROVINCES` (`tp hcm`, `ha noi`) in `hasIndependentIdentity` so unsupported structured provinces never satisfy HIGH, added 5 R4 regression tests in `research/tq01/parser.test.mjs`, and synchronized `TQ01_DECISION_RECORD.md`, `TQ01_DUPLICATE_MATCHING_RESEARCH.md`, and `TQ01_FINAL_VALIDATION_REPORT.md` with the HIGH gate and province coverage limitation.
- **Province Coverage Limitation:** Only `tp hcm` and `ha noi` are currently recognized in `VALID_PROVINCES`; other legitimate Vietnamese provinces/cities remain `MEDIUM` (`POSSIBLE_DUPLICATE`) rather than `HIGH`.
- **CI:** `CI NOT RUN` (local Windows Node.js `v26.14.0` execution only; independent test execution not yet performed).
- **Scope Confirmation:** No production source code, database schema, migration, PBI-010 implementation, `main` branch, merge, or deployment was modified.

## 3. Remediation Summary
- **R1 (Area Enum Validation):** Added `VALID_AREA_MEASUREMENT_TYPES` (`LAND`, `FLOOR`, `GROSS`, `NET`) and `normalizeAreaMeasurementType()`; identical invalid enums (`INVALID_TYPE` vs `INVALID_TYPE`) are never compatible.
- **R2 (Province/City & Address Hardening):** Added `normProvince()` and `PROVINCE_ALIASES`; province conflicts force `LOW`.
- **R3 (Strict HIGH Gate):** `hasIndependentIdentity` enforces valid matching `transactionType`, canonical `propertyTypeCode`, non-conflicting `province`, equal non-historical `district`, `EXACT` address, and compatible `areaMeasurementType` within `3%`.
- **R4 (Recognized Province Enforcement & Regression Tests):** `hasIndependentIdentity` enforces `VALID_PROVINCES` (`tp hcm`, `ha noi`) so unsupported structured provinces never satisfy HIGH; 5 R4 regression tests in `research/tq01/parser.test.mjs` verify same/different unsupported provinces, recognized aliases, structured-vs-embedded province conflict, and missing province.

## 4. Validation Evidence (117 Synthetic Pairs)
- **Clean run (`node research/tq01/evaluate_tq01.mjs`, exit code `0`):** `117/117` exact `(decision + tier)` matches (`DUPLICATE: 28/28`, `POSSIBLE_DUPLICATE: 45/45`, `NOT_DUPLICATE: 44/44`), `autoMergePrecision: 1`, `autoMergeRecall: 1`, `duplicateDetectionPrecision: 1`, `duplicateDetectionRecall: 1`, `falsePositiveAutoMerges: 0`, `falseNegativesAutoMerge: 0`, `falseNegativesDuplicateDetection: 0`.
- **Parser unit tests (`node research/tq01/parser.test.mjs`, exit code `0`):** All assertions passed.
- **Negative self-tests:** All 5 (`--inject-decision-mismatch`, `--inject-tier-mismatch`, `--inject-expected-corruption`, `--inject-duplicate-id`, `--inject-missing-expected`) exited with code `1`.

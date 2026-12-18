# TQ-01 Final Validation Report (V2)

## 1. Overall Result
**READY FOR PROJECT OWNER POLICY APPROVAL** (Policy remains `NOT APPROVED` until explicit Project Owner sign-off).

## 2. Git Evidence
- **Base branch:** `research/tq-01-owner-final-remediation` (`3de7df978295e564b1768da7e2af854d6ed73a20`)
- **Target branch:** `research/tq-01-owner-final-remediation-v2`
- **CI:** `NO CI RUN AVAILABLE` (local validation executed).
- **Scope Confirmation:** No production source code, database schema, migration, PBI-010 implementation, `main` branch, merge, or deployment was modified.

## 3. Remediation Results (R1–R4)
- **R1 (Strict Test Harness + Self-Test):** Enforces exact decision, exact tier, `fpAutoMerge === 0`, `fnAutoMerge === 0`, and `SYNTHETIC_PAIRS.length === 92`. Self-tests `--inject-decision-mismatch` (`exit 1`) and `--inject-tier-mismatch` (`exit 1`) verified.
- **R2 (`propertyTypeCode` Canonical Catalog):** Validated against the 12 canonical types from `propertyTypeConfig.ts`. Unknown/invalid/missing codes cannot satisfy `hasIndependentIdentity`.
- **R3 (Full Address Semantics):** `parseAddress` & `classifyAddress` preserve `houseNumber`, `street`, `ward`, `district` into `EXACT`, `PARTIAL`, `CONFLICT`, `UNKNOWN`. Different wards -> `CONFLICT` (`LOW`).
- **R4 (Area Semantics & Reliability):** Added `areaMeasurementType` (`LAND`, `FLOOR`, `GROSS`, `NET`, `UNKNOWN`). Incompatible or `UNKNOWN` semantics cannot satisfy `HIGH` gate.

## 4. Validation Evidence
- **Dataset size:** **92 deterministic synthetic pairs** (`PAIR-01`..`PAIR-92`).
- **Clean run (`node research/tq01/evaluate_tq01.mjs`, exit code `0`):**
  - Exact `(decision + tier)` matches: `92/92`
  - Confusion Matrix: `DUPLICATE: 26/26`, `POSSIBLE_DUPLICATE: 31/31`, `NOT_DUPLICATE: 35/35`
  - `autoMergePrecision: 1`, `autoMergeRecall: 1`, `duplicateDetectionPrecision: 1`, `duplicateDetectionRecall: 1`, `falsePositiveAutoMerges: 0`, `falseNegativesAutoMerge: 0`, `falseNegativesDuplicateDetection: 0`.

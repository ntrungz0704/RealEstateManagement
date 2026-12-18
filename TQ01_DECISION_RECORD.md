# TQ-01 Decision Record

> **Approval Status:** `NOT APPROVED` — Pending explicit Project Owner sign-off before PBI-010 implementation.

## 1. Recommended Policy (Approach B — Conservative Policy Using Available Fields)
Adopt the deterministic **Hard-Gate + Weighted Multi-Signal Policy** documented in `TQ01_DUPLICATE_MATCHING_RESEARCH.md` and implemented in `research/tq01/evaluate_tq01.mjs`:
- **HIGH (`DUPLICATE` -> `AUTO_MERGED`):** `!ambiguousFloor && score >= 80 && hasIndependentIdentity`, where `hasIndependentIdentity` requires valid matching `transactionType`, valid matching `propertyTypeCode` (canonical 12-type catalog), both `district`s present & equal (non-historical), `addrStatus === "EXACT"` (no ward/district conflict), and compatible `areaMeasurementType` with `areaSqm` diff `<= 3%`. **`exact_url` (+35) never independently authorizes `HIGH`.**
- **MEDIUM (`POSSIBLE_DUPLICATE` -> `PENDING_REVIEW`):** `45 <= score < 80`, or missing/ambiguous fields that prevent `HIGH`.
- **LOW (`NOT_DUPLICATE` -> `NEW`):** `score < 45` or confirmed contradiction (`SALE` vs `RENT`, valid `propertyTypeCode` mismatch, `APARTMENT` unit token mismatch, `addressLine` `CONFLICT`, unmapped `district` mismatch, or malformed record).

## 2. Decisions Requiring Project Owner Approval
1. Approve `HIGH >= 80` with the strict `hasIndependentIdentity` gate.
2. Approve `MEDIUM >= 45` for `PENDING_REVIEW`.
3. Approve Approach B for area semantics (conservative `areaMeasurementType` compatibility; `UNKNOWN` or incompatible semantics cannot satisfy `HIGH`).

## 3. PBI-010 Readiness Verdict
**PASS WITH LIMITATIONS — READY FOR PROJECT OWNER POLICY APPROVAL** (Synthetic validation `98/98` does not establish real-world production precision/recall; `TQ-01 POLICY STATUS: NOT APPROVED — AWAITING PROJECT OWNER SIGN-OFF`).

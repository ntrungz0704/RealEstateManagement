# TQ-01 Decision Record

> **Approval Status:** `APPROVED` — Explicitly approved by Project Owner on `2026-12-18`.

## 1. Recommended Policy (Approach B — Conservative Policy Using Available Fields)
Adopt the deterministic **Hard-Gate + Weighted Multi-Signal Policy** documented in `TQ01_DUPLICATE_MATCHING_RESEARCH.md` and implemented in `research/tq01/evaluate_tq01.mjs`:
- **HIGH (`DUPLICATE` -> `AUTO_MERGED`):** `!ambiguousFloor && score >= 80 && hasIndependentIdentity`, where `hasIndependentIdentity` requires valid matching `transactionType`, valid matching canonical `propertyTypeCode` (12-type catalog), both structured `province`s present, equal, and recognized by `VALID_PROVINCES` (`tp hcm`, `ha noi`), no structured-versus-embedded `province` or `district` conflict, both structured `district`s present, equal, and non-historical, `addrStatus === "EXACT"`, no `unrecognizedSegments` (`!hasUnrecognized`), no conflicting `duplicateComponents`, and compatible `areaMeasurementType` with `areaSqm` diff `<= 3%`. **`exact_url` (+35) never independently authorizes `HIGH`.**
- **Province Coverage Limitation:** `VALID_PROVINCES` currently recognizes only `tp hcm` and `ha noi`; other legitimate Vietnamese provinces/cities cannot satisfy `HIGH` and remain `MEDIUM` (`POSSIBLE_DUPLICATE`) when evidence is otherwise compatible. This is a conservative coverage limitation, not proof that properties are different.
- **MEDIUM (`POSSIBLE_DUPLICATE` -> `PENDING_REVIEW`):** `45 <= score < 80`, or missing/ambiguous fields that prevent `HIGH`.
- **LOW (`NOT_DUPLICATE` -> `NEW`):** `score < 45` or confirmed contradiction (`SALE` vs `RENT`, valid `propertyTypeCode` mismatch, `APARTMENT` unit token mismatch, `province` conflict including structured-vs-embedded `province` conflict, `addressLine` `CONFLICT`, unmapped `district` mismatch including structured-vs-embedded `district` conflict, or malformed record).

## 2. Approved Policy Decisions (2026-12-18)
1. **APPROVED:** `HIGH >= 80` with the strict `hasIndependentIdentity` hard gate (all 14 mandatory conditions).
2. **APPROVED:** `MEDIUM` (`45 <= score < 80`) routed to `PENDING_REVIEW`.
3. **APPROVED:** `LOW` (`score < 45` or confirmed hard conflict) classified as `NOT_DUPLICATE`.
4. **APPROVED:** Approach B for area semantics (conservative `areaMeasurementType` compatibility; `UNKNOWN` or incompatible semantics cannot satisfy `HIGH`).

## 3. PBI-010 Readiness Verdict
**READY FOR PBI-010 IMPLEMENTATION WITH LIMITATIONS** (TQ-01 Policy `APPROVED` on `2026-12-18`; synthetic validation `117/117` does not establish real-world production precision/recall; `VALID_PROVINCES` covers `tp hcm` and `ha noi` only).

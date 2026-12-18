# TQ-01 Synthetic Duplicate Matching Evaluation (76 Pairs)

> **Status:** NOT APPROVED — Pending Project Owner policy approval. Synthetic results do not prove real-world production accuracy.

## How to Execute
```bash
node research/tq01/evaluate_tq01.mjs
```

## Expected Output
- Evaluates **76 deterministic synthetic pairs** covering URL identity vs property identity, structured address parsing, missing vs conflicting enums, area mismatch conservatism, apartment unit vs floor-only ambiguity, historical boundaries, and malformed inputs.
- Prints:
  - Total pairs (`76`) and exact `(decision + tier)` matches (`76/76`).
  - 3×3 Confusion Matrix (`DUPLICATE`: 23/23, `POSSIBLE_DUPLICATE`: 22/22, `NOT_DUPLICATE`: 31/31).
  - `autoMergePrecision` (`1`), `autoMergeRecall` (`1`), `duplicateDetectionPrecision` (`1`), `duplicateDetectionRecall` (`1`), `falsePositiveAutoMerges` (`0`), `falseNegativesAutoMerge` (`0`), `falseNegativesDuplicateDetection` (`0`).
- Exits with code `0` when `falsePositiveAutoMerges === 0 && falseNegativesAutoMerge === 0`; exits with code `1` otherwise.

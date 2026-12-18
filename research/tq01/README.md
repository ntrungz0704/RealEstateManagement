# TQ-01 Synthetic Duplicate Matching Evaluation (56 Pairs)

## How to Execute
```bash
node research/tq01/evaluate_tq01.mjs
```

## Expected Output
- Evaluates **56 deterministic synthetic pairs** covering historical administrative boundaries, URL identity vs property identity, address conflict levels, unit identifiers, and malformed/edge-case inputs.
- Prints:
  - Total pairs (`56`) and exact `(decision + tier)` matches (`54/56`).
  - 3×3 Confusion Matrix (`DUPLICATE`, `POSSIBLE_DUPLICATE`, `NOT_DUPLICATE`).
  - `autoMergePrecision` (`1.0000`), `autoMergeRecall` (`1.0000`), `duplicateDetectionRecall` (`0.9667`), `falsePositiveAutoMerges` (`0`), `falseNegativesAutoMerge` (`0`), `falseNegativesDuplicateDetection` (`1`).
- Exits with code `0` when `falsePositiveAutoMerges === 0 && falseNegativesAutoMerge === 0`; exits with code `1` otherwise.

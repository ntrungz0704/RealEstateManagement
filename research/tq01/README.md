# TQ-01 Synthetic Duplicate Matching Evaluation

## How to Execute
```bash
node research/tq01/evaluate_tq01.mjs
```

## Expected Output
- Evaluates **42 deterministic synthetic pairs** covering 20 duplicate/non-duplicate/ambiguous scenarios and edge cases.
- Prints:
  - Total pairs and exact label matches (`42/42`).
  - 3×3 Confusion Matrix (`DUPLICATE`, `POSSIBLE_DUPLICATE`, `NOT_DUPLICATE`).
  - `highAutoMergePrecision`, `duplicateRecall`, `falsePositiveAutoMerges`, `falseNegatives`.
- Exits with code `0` when `falsePositiveAutoMerges === 0` and all pairs match expected labels; exits with code `1` otherwise.

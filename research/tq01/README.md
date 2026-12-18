# TQ-01 Synthetic Duplicate Matching Evaluation (92 Pairs)

> **Status:** `NOT APPROVED` — Pending Project Owner policy approval. Synthetic results do not prove real-world production accuracy.

## How to Execute
```bash
node research/tq01/evaluate_tq01.mjs
node research/tq01/evaluate_tq01.mjs --inject-decision-mismatch
node research/tq01/evaluate_tq01.mjs --inject-tier-mismatch
```

## Expected Output
- Standard run: `92/92` exact `(decision + tier)` matches, exit code `0`.
- Injection self-tests: both `--inject-decision-mismatch` and `--inject-tier-mismatch` exit with code `1`.

# TQ-01 Synthetic Duplicate Matching Evaluation (104 Pairs)

> **Status:** `TQ-01 POLICY STATUS: NOT APPROVED — AWAITING PROJECT OWNER SIGN-OFF.`

## How to Execute
```bash
node research/tq01/evaluate_tq01.mjs
node research/tq01/evaluate_tq01.mjs --inject-decision-mismatch
node research/tq01/evaluate_tq01.mjs --inject-tier-mismatch
node research/tq01/evaluate_tq01.mjs --inject-expected-corruption
node research/tq01/evaluate_tq01.mjs --inject-duplicate-id
node research/tq01/evaluate_tq01.mjs --inject-missing-expected
```

## Expected Output
- Standard run: `104/104` exact `(decision + tier)` matches (`DUPLICATE: 28/28`, `POSSIBLE_DUPLICATE: 39/39`, `NOT_DUPLICATE: 37/37`), exit code `0`.
- All 5 negative injection self-tests exit with code `1`.

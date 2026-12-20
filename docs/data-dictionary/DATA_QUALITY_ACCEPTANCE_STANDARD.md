# Data Quality & Acceptance Standard (Proposed Targets)

> **Important:** All thresholds below are **proposed acceptance targets** for future crawler/import benchmarks, NOT measured results.

## 1. Proposed Precision & Recall Thresholds

| Field Group | Proposed Precision | Proposed Recall | Scoring Rule |
|---|---:|---:|---|
| Listing ID / URL | 100% | 100% | Exact match when source provides reliable identifier |
| Price + Unit | ≥ 99% | ≥ 95% | Exact integer VND + correct `price_unit`; uncertain values left `NULL` |
| Area + Measurement Type | ≥ 99% | ≥ 95% | Within ±0.01 m² + accurate `area_measurement_type` |
| Address | ≥ 98% | ≥ 90% | Normalized province/district/ward/street without hallucination |
| Property Type | ≥ 98% | ≥ 95% | Exact canonical `property_type_code` |
| Other Features | ≥ 95% | ≥ 85% | Exact value + unit match |

## 2. Metric Definitions
- **Precision** = `TP / (TP + FP)` where `TP` = extracted value matches ground truth; `FP` = extracted value disagrees with ground truth or fabricated when source lacked the field.
- **Recall** = `TP / (TP + FN)` where denominator excludes listings where the source genuinely omitted the field (`NOT_PROVIDED`).
- **Address Completeness (OD-DATA-07):** Legitimate missing `district` values (e.g., merged-ward administrative units) are NOT penalized as extraction failures when the source does not provide a district.
- **PII-Safe Logging & Export (OD-DATA-06):** All benchmark fixtures and logs must mask or anonymize phone numbers, emails, and personal identifiers.
- **Precision Priority:** For financially/legally sensitive fields (price, area, legal status), leaving an ambiguous value `UNKNOWN`/`NULL` is strictly preferred over fabricating a wrong value.

## 3. Benchmark Design
- **Sample Size:** Minimum **100 manually labeled listings per source** (or actual available sample size with explicit limitation if < 100).
- **Ground Truth:** Manually labeled by domain reviewer from static HTML/CSV snapshots; zero real customer PII included in benchmark fixtures.

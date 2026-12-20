# Data Quality & Acceptance Standard (Implementation-Ready)

> **Note:** All thresholds below are **proposed acceptance targets** for future crawler/import benchmarks, NOT measured production results.

## 1. Comprehensive 8-Group Quality Metric Specification

| # | Quality Group | Metric Name | Formula | Numerator / Denominator | Proposed Target |
|---|---|---|---|---|---|
| 1 | **Extraction Accuracy** | Field Precision | `TP / (TP + FP)` | Exact ground-truth matches / All non-null extracted values (fabricated values count as `FP`) | Price/Area ≥ 99%; Address/Type ≥ 98%; Other ≥ 95% |
| 2 | **Extraction Accuracy** | Field Recall | `TP / (TP + FN)` | Exact matches / All listings where source actually provides the field (`NOT_PROVIDED` excluded; missing `district` in merged-ward sources excluded per OD-DATA-07) | Price/Area/Type ≥ 95%; Address ≥ 90%; Other ≥ 85% |
| 3 | **Normalization** | Unit & Type Validity | `ValidNormalized / TotalNonNull` | Values passing canonical enum/integer-VND/positive-area rules / All non-null normalized values | 100% |
| 4 | **Duplicate Classification (TQ-01)** | Duplicate Precision & Recall | `TP / (TP + FP)` & `TP / (TP + FN)` | Evaluated separately on TQ-01 tiers: `HIGH >= 80` (+ hard gates), `MEDIUM 45–79` (`PENDING_REVIEW`), `LOW < 45` or hard conflict (`NOT_DUPLICATE`). Zero auto-merge/overwrite. | Precision ≥ 98% on `HIGH`; Recall ≥ 90% on `HIGH+MEDIUM` |
| 5 | **Change Detection (OD-DATA-03)** | Source Change Precision & Recall | `DetectedTrueChanges / AllDetectedChanges` | Distinguishes source price/status observations (`source_listing_observations`) from broker manual edits (`property_history`). | Precision ≥ 99%; zero silent overwrites |
| 6 | **Provenance (OD-DATA-02)** | Provenance Completeness | `FieldsWithOrigin / TotalPopulatedFields` | Every populated canonical field has `origin_type`, `source_record_id` (if source-provided), and timestamp. | 100% |
| 7 | **Manual Review (OD-DATA-04)** | Review & Override Auditability | `LoggedOverrides / TotalManualOverrides` | Tracks review completeness, unresolved rate, override rate, and 100% audit trail logging. | 100% audit trail |
| 8 | **PII Protection (OD-DATA-06)** | Zero PII Leakage in Logs | `PiiLeaksInLogs` | Automated scan of application/error/debug logs & test fixtures for unmasked phone/email/PII. | `0` leaks |

## 2. Benchmark & Ground-Truth Methodology
- **Sample Size:** Minimum **100 manually labeled listings per source** (if a source has fewer valid samples, report exact sample size and limitation).
- **Ground Truth:** Created by domain reviewer from static HTML/CSV snapshots using synthetic/anonymized contact data.
- **Precision-First Principle:** Leaving an ambiguous price, area, or legal value as `UNKNOWN`/`NULL` is strictly preferred over fabricating an unverified value.

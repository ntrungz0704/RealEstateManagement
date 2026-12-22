# Master Product Roadmap (`MASTER_PRODUCT_ROADMAP`)

```mermaid
flowchart TD
  GOV1["WP-GOV-01\nFull Audit (Approved)"]
  GOV2["WP-GOV-02\nDoc Sync & Governance"]
  UAT11C["WP-11C-UAT\nFinance Owner Acceptance"]

  EX2A["WP-EXCEL-02A\nWorkbook Analyzer"]
  EX2B["WP-EXCEL-02B\nIntelligent Mapping"]

  WEB1A["WP-WEB-01A\nAdapter Arch"]
  WEB1B["WP-WEB-01B\nScanner Engine"]
  WEB1C["WP-WEB-01C\nSite Adapters"]
  WEB1D["WP-WEB-01D\nReview & Import"]

  ING3["WP-INGEST-03\nCross-Source QA"]

  IMG1G["WP-IMAGE-01G\nMarketing Image Picker"]
  IMG1H["WP-IMAGE-01H\n5,585-Prop Backfill"]
  MKT1["WP-MKT-01..05\nMarketing Operations"]

  FIN2["WP-FIN-02\nMulti-Participant Split"]
  DASH2["WP-DASH-02\nCashflow Dashboard"]
  FIN3["WP-FIN-03\nReconciliation & Reports"]

  AUTO1["WP-AUTO-01..04\nEvent-Driven Automation"]
  EXT["WP-EXT-01A..01D\nBrowser Extension (DEFERRED)"]

  GOV1 --> GOV2
  GOV2 --> UAT11C
  GOV2 --> EX2A --> EX2B --> ING3
  GOV2 --> WEB1A --> WEB1B --> WEB1C --> WEB1D --> ING3
  GOV2 --> IMG1G --> MKT1
  GOV2 --> IMG1H
  UAT11C --> FIN2 --> FIN3
  UAT11C --> DASH2
  ING3 --> AUTO1
  ING3 -.->|"Only if Web Scanner gaps proven"| EXT
```

## Recommended Execution Sequence
1. **Stage 0 (Governance & Closeout):** Merge pending PRs (`WP-IMAGE-01F`, `fix/customer-name-location-separation`) + `WP-GOV-02` + `WP-11C-UAT`.
2. **Stage 1 (Excel Intelligence & Image Utilization):** `WP-EXCEL-02A` → `WP-EXCEL-02B` (parallel: `WP-IMAGE-01G`, `WP-IMAGE-01H`).
3. **Stage 2 (Web Scanner & Finance Expansion):** `WP-WEB-01A` → `01B` → `01C` → `01D` (parallel: `WP-FIN-02`, `WP-DASH-02`).
4. **Stage 3 (Cross-Source Validation & Operations):** `WP-INGEST-03`, `WP-MKT-01..05`, `WP-FIN-03`, `WP-AUTO-01..04`.
5. **Stage 4 (Deferred / Conditional):** `WP-EXT-01A..01D` (`DEFERRED` until real-world Web Scanner evaluation proves concrete limitations).

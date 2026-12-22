# WP-UAT — G5 Physical Chrome/Edge/Cốc Cốc Execution Report

- **Repository:** `ntrungz0704/RealEstateManagement`
- **PR:** [#32](https://github.com/ntrungz0704/RealEstateManagement/pull/32)
- **Branch / HEAD:** `fix/wp-web-01c-r2-complete-ingestion` @ `9cc03a397e8b4b5250c745cd3b8df7dd7452df85`
- **Test Date:** 2026-12-23
- **Browser:** Cốc Cốc (Chromium-based)
- **Extension ID:** `declckkmompkcldjgkkgiaooodiejfjl`
- **Final G5 Verdict:** **`PASS — PHYSICAL USER VERIFICATION COMPLETE`**

## Scenario Results (Physical Evidence Provided by Project Owner)

| Scenario | Description | Status | Evidence |
|---|---|---|---|
| **UAT-01** | Extension installation (`Load unpacked` in Cốc Cốc) | **PASS** | Owner screenshot: installed v1.0.0, enabled, ID `declckkmompkcldjgkkgiaooodiejfjl` |
| **UAT-02** | Backend Auth & Connection (`OD-AUTH-EXT-01` Bearer + `chrome.storage.session`) | **PASS** | Owner screenshot: `Đã kết nối CRM (admin)` |
| **UAT-03** | Website detection (`batdongsan.com.vn` supported; `chatgpt.com` rejected) | **PASS** | Owner screenshots on `batdongsan.com.vn` & `chatgpt.com` |
| **UAT-04** | L1 Full Extraction (`batdongsan.com.vn`) | **PASS** | Extracted listing ID, title, price, area, address, description, 20 images |
| **UAT-05** | TQ-01 Duplicate Detection & Human Confirmation (`confirm-create`) | **PASS** | Explicit confirmation created `BDS-5586`; no auto-overwrite of `BDS-5585..` |
| **UAT-06** | Persistence & Fail-Closed Image Policy | **PASS** | Owner screenshot: `BDS-5586` in `/properties` (`5.586 bất động sản`), `Có ảnh chờ duyệt (20)`, `Ảnh đang chờ xác minh quyền`, `Mở tin gốc` provenance link |

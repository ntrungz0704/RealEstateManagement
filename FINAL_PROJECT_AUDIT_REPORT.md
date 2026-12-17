# FINAL PROJECT AUDIT & HANDOVER REPORT
## Real Estate CRM & Property Source Management

> **Phiên bản:** v2.3 (Targeted ERD Cardinality & Polymorphic Reference Fix)  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Documentation Finalized & 3-Way Data Sync Verified — Pending Project Owner Sign-off (Chưa viết mã nguồn ứng dụng)

---

## A. Executive Summary
- **Nội dung đã khắc phục (Post-Audit v2.0 Remediation):**
  1. **Data Architecture Synchronization (Critical):** Đồng bộ 100% `DOMAIN_MODEL.md`, `ERD.md` và `DATA_DICTIONARY.md` (v2.0) — xóa hoàn toàn `Property.Status` & `OverallVerificationStatus` cũ, thay bằng 2 chiều độc lập (`AvailabilityStatus` 6 trạng thái & `VerificationStatus` 4 trạng thái + 6 nhóm xác minh), bổ sung đầy đủ thực thể/quan hệ/từ điển cho `PropertyTypeConfig`, `PropertyMedia`, `ViewingAppointment`, `Task` và `Reminder`.
  2. **Duplicate Detection AC (High):** Cập nhật `AC-010` trong `ACCEPTANCE_CRITERIA.md` (v2.1) phân tách đủ 3 kết quả (`High` auto-merge, `Medium` user confirm, `Low` keep separate), bảo toàn `SourceRecord`, lịch sử gộp, Undo Merge, không ghi đè dữ liệu đã xác minh và giữ `TQ-01` mở.
  3. **Internal Links (Medium):** Thay thế toàn bộ 24 đường dẫn `file:///e:/RealEstateManagement/...` trên 11 file bằng đường dẫn tương đối chuẩn Markdown; kết quả kiểm tra tự động: **`0` link `file:///` còn lại, `0` link tương đối bị gãy**.
  4. **AC Metadata & Backup Coverage (Medium):** Cập nhật metadata `ACCEPTANCE_CRITERIA.md` v2.1 (tham chiếu `PRODUCT_BACKLOG.md` v2.0) và làm rõ gói sao lưu đầy đủ (`SQLite snapshot` + `media/` + `documents/` + `backup-manifest.json` SHA-256 + thứ tự khôi phục + xử lý lỗi thiếu/hỏng file + `PRE_RESTORE` snapshot) tại `SYSTEM_ARCHITECTURE.md`, `PROPERTY_SPEC.md` và `AC-019`.
- **Remaining Blockers:** Project Owner ký duyệt cuối cùng trên nhánh `review/real-estate-product-documentation` trước khi khởi động Wave 1.

---

## B. Confirmed Decisions Consolidated

- **`OQ-01` (CRM MVP):** Pipeline 7 bước (thủ công), `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản, `Interaction History`, nguồn khách thủ công (dropdown/tag). Loại Facebook/Zalo, Calendar nâng cao, Automation nâng cao.
- **`OQ-02` (Property Media & Documents):** Nhiều ảnh BĐS, xem ảnh trong hồ sơ BĐS, upload PDF & tài liệu cơ bản có phân loại; lưu file thực tế trong thư mục cục bộ tách biệt, lưu metadata/tham chiếu trong SQLite (không lưu binary trong SQLite).
- **`OQ-03` (Marketing Positioning):** Giữ 2 trụ cột dài hạn (*Property Source Management* & *Marketing Operations*); ưu tiên hoàn thiện *Property Source Management + CRM Core* trước.
- **`OQ-04` (i18n):** MVP 100% tiếng Việt, chuẩn bị kiến trúc i18n/translation keys, không có nút chuyển ngôn ngữ; tiếng Anh ở giai đoạn sau.
- **`OQ-05` (Transaction & Property Types):** Hỗ trợ cả `SALE` và `RENT`; 12 loại hình mặc định mở rộng qua cấu hình (không hardcode); tôn trọng ngữ cảnh `SALE`/`RENT` trong giá, Search và Matching.
- **`OQ-06` (Natural Language Search):** Local Vietnamese rule-based parser (không AI API/Local LLM), luồng 4 bước (nhập → phân tích bộ lọc → người dùng xác nhận → tìm kiếm); mở rộng AI sau này.
- **`OQ-07` (Duplicate Detection):** High (auto-merge) / Medium (warn & confirm) / Low (keep separate); bảo toàn mọi `SourceRecord`, lưu lịch sử gộp, hỗ trợ **Undo Merge**, không ghi đè dữ liệu đã xác minh; xem xét đa trường (giá không phải tiêu chí duy nhất); không tự bịa ngưỡng/công thức.
- **`OQ-08` (Website Crawler):** Kiến trúc local-first nâng cao (đa website qua adapter, URL thủ công, trang danh sách nơi được phép, quét định kỳ, queue, concurrency/resource limits, pause/resume/cancel, cấu hình từng website); tuân thủ nghiêm ToS, không vượt CAPTCHA/anti-bot, không tự kết luận đã bán.
- **`OQ-09` (Availability & Verification):** 2 chiều độc lập — **6 trạng thái Availability** (`Mới thu thập`, `Đang bán`, `Đang cho thuê`, `Tạm ngưng`, `Đã giao dịch`, `Không khả dụng`) & **4 trạng thái Verification** (`Chưa xác minh`, `Đang xác minh`, `Đã xác minh`, `Cần xác minh lại`) + **6 nhóm xác minh**.
- **`OQ-10` (Backup & Auth):** Backup tự động hàng ngày, Backup thủ công ngay, chọn thư mục cục bộ, retention & tự động dọn bản cũ, Restore kiểm tra toàn vẹn (không Google Drive ở MVP). Auth: 1 tài khoản username/password cục bộ, băm mật khẩu an toàn, phân biệt rõ với full-disk encryption.
- **`OQ-MATCH-01` & `OQ-MATCH-02`:** **NO SCORING IN MVP** (bỏ hoàn toàn điểm %, trọng số 35/30/20/15, ngưỡng 70/40). Dùng lọc theo điều kiện + Over-Budget Tolerance (`<= 10%` và `> 10%–20%` = Near Match; `> 20%` loại mặc định), hiển thị rõ giá & chênh lệch.
- **Approved Tech Stack:** React + TypeScript + Vite + Tailwind CSS + Radix UI/shadcn + TanStack Table | Node.js + TypeScript + Fastify (Modular Monolith) | SQLite (WAL + FTS5) + **Drizzle ORM** | ExcelJS + PapaParse | Cheerio + Playwright (khi cần & được phép) | Local Vietnamese rule-based parser.

---

## C. Changed Files (Đợt cập nhật Finalization)

| File Path | What Changed | Why It Changed |
|---|---|---|
| `README.md` | Viết mới đầy đủ nội dung từ file trống (0 bytes). | Hoàn thiện trang mục lục & tổng quan dự án (Yêu cầu Mục 8). |
| `00_Project_Context/PROJECT_OVERVIEW.md` | Cập nhật v1.1: đồng bộ tầm nhìn 2 trụ cột & trạng thái câu hỏi mở. | Phản ánh `OQ-03` và hoàn tất Discovery. |
| `01_Product_Discovery/DISCOVERY_DECISIONS.md` | Cập nhật v2.0: hợp nhất toàn bộ `OQ-01`–`OQ-10`, `OQ-MATCH-01/02`, Tech Stack. | Tạo nguồn chân lý duy nhất (Single Source of Truth). |
| `01_Product_Discovery/OPEN_QUESTIONS.md` | Cập nhật v2.0: đánh dấu `RESOLVED` toàn bộ 12 câu hỏi; tách 2 câu hỏi kỹ thuật `TQ-01`, `TQ-02`. | Quản lý trạng thái câu hỏi mở minh bạch (Mục 7). |
| `02_Product_Requirements/MVP_SCOPE.md` | Cập nhật v2.0: bổ sung Media/PDF cục bộ, Pipeline 7 bước, Viewing/Task, Crawler nâng cao, Condition-based Matching. | Đồng bộ phạm vi MVP đã chốt. |
| `02_Product_Requirements/BUSINESS_RULES.md` | Cập nhật v2.0: cập nhật `BR-PROP-06/07`, `BR-COLL-04/05/06`, `BR-CRM-02/05`, `BR-OPS-03`. | Phản ánh chính xác quy tắc nghiệp vụ mới. |
| `02_Product_Requirements/PRD.md` | Cập nhật v2.0: cập nhật MVP Scope, `FR-SRCH-02` (4 bước rule-based), `FR-MATCH-01` (NO SCORING). | Loại bỏ mâu thuẫn & quy tắc lỗi thời. |
| `05_Data_Architecture/DOMAIN_MODEL.md` | Cập nhật v2.0: thêm `PropertyTypeConfig`, `Task`, chốt `PropertyMedia` (local file + SQLite metadata), `ViewingAppointment`, 2 chiều trạng thái độc lập. | Đồng bộ `OQ-01`, `OQ-02`, `OQ-05`, `OQ-09`. |
| `06_Functional_Specification/MATCHING_SPEC.md` | Viết lại v2.0: xóa hoàn toàn điểm %, trọng số 35/30/20/15, ngưỡng 70/40; chuyển sang lọc điều kiện + Over-Budget Tolerance 10–20%. | Thực thi nghiêm `OQ-MATCH-01` & `OQ-MATCH-02`. |
| `06_Functional_Specification/PROPERTY_SPEC.md` | Cập nhật v2.0: 6 Availability + 4 Verification + 6 nhóm, 12 loại hình, Media/PDF cục bộ, NL Search 4 bước, Daily Backup + retention. | Đồng bộ `OQ-02`, `OQ-05`, `OQ-06`, `OQ-09`, `OQ-10`. |
| `06_Functional_Specification/SOURCE_SPEC.md` | Cập nhật v2.0: Crawler nâng cao + tuân thủ ToS; Duplicate High/Medium/Low + Undo Merge (không bịa ngưỡng). | Đồng bộ `OQ-07`, `OQ-08`. |
| `06_Functional_Specification/CUSTOMER_CRM_SPEC.md` | Cập nhật v2.0: chốt Pipeline 7 bước thủ công, `ViewingAppointment`, `Task` & `Reminder`. | Đồng bộ `OQ-01`. |
| `07_UX_Design/WIREFRAME/WF_CUSTOMER_LIST_AND_DETAIL.md` | Xóa điểm `[96/100]` / `+35/35đ`, thay bằng `Normal Match` & `Near Match (+5%)`. | Đồng bộ `OQ-MATCH-01/02` trên wireframe. |
| `09_MVP_Planning/PRODUCT_BACKLOG.md` | Cập nhật v2.0: đồng bộ mô tả `PBI-004`–`PBI-015` với các quyết định đã chốt. | Giữ Backlog khớp 100% với MVP Scope. |
| `09_MVP_Planning/ACCEPTANCE_CRITERIA.md` | Cập nhật `AC-015` và Unit Tests theo hướng NO SCORING + Over-Budget Tolerance. | Loại bỏ AC dựa trên điểm số cũ. |
| `10_Technical_Architecture/TECH_STACK.md` | Cập nhật v2.0: chốt Approved Tech Stack (bao gồm Drizzle ORM, ExcelJS/PapaParse, Cheerio/Playwright, Local file storage). | Phản ánh phê duyệt Tech Stack chính thức. |
| `10_Technical_Architecture/SYSTEM_ARCHITECTURE.md` | Cập nhật v2.0: tách thư mục file media/PDF khỏi SQLite; cập nhật Daily Backup + Retention. | Đồng bộ `OQ-02`, `OQ-10`. |
| `10_Technical_Architecture/SECURITY.md` | Cập nhật v2.0: phân biệt rõ password hashing với full-disk encryption; 1 tài khoản cục bộ. | Đồng bộ `OQ-10`. |

---

## D. Cross-Document Consistency Audit

| Kiểm tra | Kết quả | Bằng chứng / Ghi chú |
|---|---|---|
| 1. Product Vision vs MVP Scope | **PASS** | `PROJECT_OVERVIEW.md`, `DISCOVERY_DECISIONS.md`, `MVP_SCOPE.md`, `README.md` thống nhất 2 trụ cột dài hạn & Core MVP. |
| 2. CRM entities vs workflows & screens | **PASS** | `ViewingAppointment`, `Task`, `Reminder`, Pipeline 7 bước đã đồng bộ trong `DOMAIN_MODEL.md`, `CUSTOMER_CRM_SPEC.md`, `PRODUCT_BACKLOG.md`. |
| 3. Property Media vs storage architecture | **PASS** | File lưu thư mục cục bộ tách biệt, metadata trong SQLite (`DOMAIN_MODEL.md`, `PROPERTY_SPEC.md`, `SYSTEM_ARCHITECTURE.md`). |
| 4. SALE/RENT logic across Property, Search & Matching | **PASS** | `PROPERTY_SPEC.md`, `MATCHING_SPEC.md`, `PRD.md` đều tôn trọng `TransactionType`. |
| 5. Availability vs Verification independence | **PASS** | 6 Availability + 4 Verification + 6 nhóm độc lập trong `BUSINESS_RULES.md`, `DOMAIN_MODEL.md`, `PROPERTY_SPEC.md`. |
| 6. Duplicate Detection vs SourceRecord preservation | **PASS** | High/Medium/Low, Undo Merge, bảo toàn `SourceRecord`, không ghi đè dữ liệu đã xác minh (`SOURCE_SPEC.md`, `BUSINESS_RULES.md`). |
| 7. Crawler vs Data Integrity & Compliance | **PASS** | Queue, adapters, pause/resume/cancel, tuân thủ ToS, không vượt CAPTCHA, không tự kết luận đã bán (`SOURCE_SPEC.md`). |
| 8. NL Search vs Local Rule-based architecture | **PASS** | Luồng 4 bước, không AI/LLM, sẵn sàng mở rộng (`PRD.md`, `PROPERTY_SPEC.md`, `TECH_STACK.md`). |
| 9. Matching vs NO-SCORING decision | **PASS** | Đã xóa sạch điểm %, trọng số 35/30/20/15, ngưỡng 70/40 tại `MATCHING_SPEC.md`, `WF_CUSTOMER_LIST_AND_DETAIL.md`, `PRODUCT_BACKLOG.md`, `ACCEPTANCE_CRITERIA.md`. |
| 10. Backup/Restore vs Local storage | **PASS** | Gói sao lưu đầy đủ (`SQLite snapshot` + `media/` + `documents/` + `backup-manifest.json` SHA-256), thứ tự khôi phục, `PRE_RESTORE` snapshot và xử lý file hỏng/thiếu đã đồng bộ tại `SYSTEM_ARCHITECTURE.md`, `PROPERTY_SPEC.md`, `AC-019`. |
| 11. Authentication vs Security | **PASS** | 1 tài khoản cục bộ, Argon2id/bcrypt, phân biệt rõ với full-disk encryption (`SECURITY.md`). |
| 12. Approved Tech Stack consistency | **PASS** | `TECH_STACK.md`, `SYSTEM_ARCHITECTURE.md`, `README.md` thống nhất 100% (bao gồm Drizzle ORM). |
| 13. Backlog & AC vs Final MVP Scope | **PASS** | `PRODUCT_BACKLOG.md` v2.0 & `ACCEPTANCE_CRITERIA.md` v2.1 (`AC-010` đủ 3 mức, `AC-015` NO SCORING, `AC-019` full bundle) khớp hoàn toàn với MVP Scope v2.0. |
| 14. Internal Markdown Links | **PASS** | `0` link `file:///` còn lại; `0` link tương đối `.md` bị gãy trên toàn bộ 38 file. |
| 15. Data Architecture 3-way Sync | **PASS** | `DOMAIN_MODEL.md` (v2.1), `ERD.md` (v2.1), `DATA_DICTIONARY.md` (v2.1) đã được kiểm tra chéo 24/24 thực thể MVP, bao gồm cardinality `PROPERTY \|o--o{ SOURCE_RECORD` (optional `PropertyId`) và tách `Notification.(ReferenceType, ReferenceId)` thành tham chiếu đa hình. |

### Ma trận đối chiếu 3 chiều Data Architecture (`DOMAIN_MODEL.md` v2.1 ↔ `ERD.md` v2.1 ↔ `DATA_DICTIONARY.md` v2.1)

| Nhóm / Tiêu chí kiểm tra | Kết quả | Bằng chứng kiểm tra thực tế |
|---|---|---|
| **Property Status Model** | **PASS** | `PropertyStatus` đã bị loại khỏi bảng thực thể CSDL; `AvailabilityStatus` (6 giá trị) & `VerificationStatus` (4 giá trị) là 2 enum độc lập của `Property` trên cả 3 tài liệu. |
| **SourceRecord.PropertyId Nullability** | **PASS** | `ERD.md` dùng `PROPERTY \|o--o{ SOURCE_RECORD` (`0..1:N`), khớp `SourceRecord.PropertyId` nullable trong `DOMAIN_MODEL.md` và `DATA_DICTIONARY.md` (cho `PENDING_REVIEW` / `REJECTED`). |
| **Polymorphic vs Conventional FK** | **PASS** | Đã xóa `REMINDER \|o--o{ NOTIFICATION` khỏi ERD quan hệ; cả 3 tài liệu đều ghi rõ `Notification.(ReferenceType, ReferenceId)` là tham chiếu đa hình (không có FK `ReminderId`). |
| **Relationship Completeness** | **PASS** | Toàn bộ 21 khóa ngoại quan hệ khớp cardinality & nullability trên cả 3 tài liệu. |
| **SourceRecord Naming & Lifecycle** | **PASS** | Thống nhất `RawPayload`, `NormalizedPayload`, `DuplicateConfidence` (`HIGH`/`MEDIUM`/`LOW`, giữ `TQ-01` mở), `DuplicateStatus` (`NEW`, `PENDING_REVIEW`, `AUTO_MERGED`, `MANUAL_MERGED`, `UNMERGED`, `REJECTED`). |
| **Attachment vs PropertyMedia Scope** | **PASS** | `PropertyMedia` thuộc MVP (`OQ-02` `RESOLVED`); `Attachment` là Future Scope ngoài `PropertyMedia`. |
| **Primary Keys & Version Metadata** | **PASS** | 22 thực thể dùng `UUID` PK, 2 bảng cấu hình (`PropertyTypeConfig.Code`, `SystemSetting.Key`) dùng `String` PK; header 3 tài liệu đồng bộ v2.1. |

---

## E. Remaining Risks & Unresolved Technical Questions
1. **`TQ-01` (Duplicate Detection exact thresholds/formula):** Chưa tự bịa công thức/ngưỡng định lượng cho `High / Medium / Low` (tuân thủ `OQ-07`) — cần định nghĩa và kiểm thử trên tập dữ liệu mẫu trước khi code `PBI-010`.
2. **`TQ-02` (Per-website Crawler feasibility & ToS):** Cần kiểm chứng riêng điều khoản sử dụng và cấu trúc kỹ thuật cho từng website mục tiêu trước khi xây adapter trong Wave 2 (`OQ-08`).
3. **Đặc tả chi tiết cấp Phase 6 cho `Auth`, `Dashboard`, `Notification`:** Đã có đủ yêu cầu trong `PRD.md`, `UX_SPECIFICATION.md`, `SECURITY.md`, nhưng chưa tách file riêng trong `06_Functional_Specification/`.

---

## F. Git Handover & Branch Configuration Investigation
- **Repository:** `ntrungz0704/RealEstateManagement` (https://github.com/ntrungz0704/RealEstateManagement)
- **Review Branch:** `review/real-estate-product-documentation` (https://github.com/ntrungz0704/RealEstateManagement/tree/review/real-estate-product-documentation)
- **Branch Configuration thực tế (kiểm tra bằng `git branch -a` & `git remote show origin`):**
  - Nhánh `main` **chưa tồn tại** (cả trên local lẫn trên `origin`), do repository ban đầu hoàn toàn trống và nhánh đầu tiên được push lên là `review/real-estate-product-documentation`.
  - **Default branch (`HEAD branch`) hiện tại trên `origin`:** `review/real-estate-product-documentation`.
  - *Tuân thủ quy tắc:* Không tự ý tạo hoặc đổi tên nhánh `main`; chờ Project Owner quyết định cách cấu hình nhánh mặc định sau khi review.
- **Commit SHA & Push Status:** Xem kết quả thực tế sau khi commit và push hoàn tất trong báo cáo phản hồi cuối cùng.

---

## G. Readiness Assessment (Đánh giá riêng 7 lĩnh vực)

| Lĩnh vực | Trạng thái | Bằng chứng & Lý do |
|---|---|---|
| 1. **Product Discovery readiness** | **READY** | Toàn bộ `OQ-01`–`OQ-10` và `OQ-MATCH-01/02` đã `RESOLVED` và hợp nhất vào `DISCOVERY_DECISIONS.md` v2.0. |
| 2. **PRD readiness** | **READY** | `PRD.md`, `MVP_SCOPE.md`, `BUSINESS_RULES.md` v2.0 nhất quán 100%, không còn mâu thuẫn phạm vi. |
| 3. **UX readiness** | **READY** | Đầy đủ 12 UX Patterns, 27 màn hình, 5 bộ wireframe low-fi (đã bỏ điểm % Matching) & Design System 19 components. |
| 4. **Data Architecture readiness** | **READY** | `DOMAIN_MODEL.md` v2.1, `ERD.md` v2.1 và `DATA_DICTIONARY.md` v2.1 đã đồng bộ 100% tên thực thể, 2 chiều trạng thái độc lập, `SourceRecord.PropertyId` nullable (`0..1:N`), tham chiếu đa hình `Notification.(ReferenceType, ReferenceId)`, `PropertyTypeConfig`, `PropertyMedia`, `ViewingAppointment`, `Task`, `Reminder`. |
| 5. **Functional Specification readiness** | **READY WITH LIMITATIONS** | Đầy đủ cho Property, Source, CRM, Matching (NO SCORING); còn `TQ-01` (ngưỡng Duplicate) & `TQ-02` (danh sách adapter Crawler) cần chốt trước Wave 2. |
| 6. **Technical Architecture readiness** | **READY** | Approved Tech Stack (React/Fastify/SQLite WAL+FTS5/Drizzle ORM/ExcelJS/PapaParse/Cheerio/Playwright) đã đồng bộ xuyên suốt. |
| 7. **Implementation readiness** | **READY WITH LIMITATIONS** | Wave 1 (`PBI-001`–`PBI-006`) sẵn sàng khởi động ngay sau khi Project Owner ký duyệt bộ tài liệu; Wave 2 cần chốt thêm `TQ-01` & `TQ-02`. |

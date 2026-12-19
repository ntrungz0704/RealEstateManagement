# 13 — IMPLEMENTATION ROADMAP (SAU KHI PROJECT OWNER PHÊ DUYỆT)

1. **Gate 1 — Project Owner Decisions (`OD-11B-01`..`08`):** Đã phê duyệt và tích hợp vào `docs/wp-11b/`.
2. **Gate 2 — Project Owner Final Review & Specification Closure:** Project Owner duyệt bộ đặc tả đã đồng bộ này và cấp phép Closure / Implementation.
3. **Phase 1 — Database & Migration (`app/backend/src/core/db/`):** Thêm bảng `deals`, `deal_history`, `property_viewings` vào `schema.ts` và `applyDealAndViewingMigrations()` idempotent vào `migrate.ts`.
4. **Phase 2 — Backend Modules (`app/backend/src/modules/deal/`, `viewing/`):** Triển khai `DealService`, `ViewingService`, routes `/api/v1/deals/*`, `/api/v1/viewings/*`, và toàn bộ unit/integration/transaction tests.
5. **Phase 3 — Frontend UI (`app/frontend/src/pages/deals/`, `components/viewing/`):** Triển khai `/deals`, `/deals/new`, `/deals/:id`, tích hợp tab Lượt xem trong Customer/Property Detail, và component tests.
6. **Phase 4 — Verification & Acceptance:** Full regression (`backend test`, `frontend test`, `typecheck`, `lint`, `build`), kiểm tra Backup/Restore tương thích, Browser QA, rồi trình Project Owner nghiệm thu trước khi sang **WP-11C (Commission & Cashflow)**.

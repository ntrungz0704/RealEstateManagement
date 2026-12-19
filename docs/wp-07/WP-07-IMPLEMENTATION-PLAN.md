# WP-07 — KẾ HOẠCH TRIỂN KHAI (IMPLEMENTATION PLAN)

## Phase 1: Database & Backend Module
- Tạo Drizzle schema & migration cho `shortlist_items` (hoặc `shortlists` + `shortlist_items` theo `OD-07-01`).
- Implement `shortlist.service.ts` và `shortlist.routes.ts`, đăng ký trong `app.ts`.
- Viết unit & integration tests trong `shortlist.test.ts`.

## Phase 2: Frontend `/shortlist` & Property Integration
- Tạo `shortlistApi.ts` và `ShortlistPage.tsx`.
- Thay thế `PlaceholderPage` tại `/shortlist` trong `App.tsx`.
- Bổ sung nút "Thêm vào Shortlist" trên `PropertyDetailPage`.
- Viết frontend tests trong `shortlist.test.tsx`.

## Phase 3: Verification & Quality Gates
- Chạy full backend tests, full frontend tests, `typecheck`, `lint`, `build`, `git diff --check`.
- Thực hiện Final Acceptance Audit trước khi xin phép merge vào `main`.
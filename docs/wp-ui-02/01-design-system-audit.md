# WP-UI-02 — Design System & Application Shell Audit

## 1. Application Shell (`AppShell`, `Sidebar`, `Topbar`)
- **Sidebar (`app/frontend/src/layouts/Sidebar.tsx`):**
  - Enterprise Navy (`#0f172a`) with clear section groupings (`ĐIỀU HÀNH`, `NGUỒN HÀNG`, `KHÁCH HÀNG`, `HỆ THỐNG`).
  - Sticky full-height (`sticky top-0 h-screen`) on desktop, slide-over mobile drawer on `< lg`.
  - Active route highlighted with blue pill (`bg-blue-600 text-white`).
  - Consistent Lucide icons across all 9 navigation entries.
- **Topbar (`app/frontend/src/layouts/Topbar.tsx`):**
  - Sticky top (`sticky top-0 z-20`) with subtle backdrop blur and border-b (`border-slate-200`).
  - Breadcrumb, global quick-search shortcut, and account/logout controls.

## 2. Shared Layout & Typography Tokens
- **`PageContainer` (`app/frontend/src/components/layout/PageContainer.tsx`):** Standardized max-width and responsive horizontal padding across all routes.
- **`PageHeader` (`app/frontend/src/components/layout/PageHeader.tsx`):** Standardized in WP-UI-02 to `text-xl font-bold tracking-tight text-slate-900` with optional badge and right-aligned action cluster.
- **Semantic Status Colors:**
  - Verified / Completed: Emerald (`bg-emerald-50 text-emerald-700`)
  - Unverified / Pending / Warning: Amber (`bg-amber-50 text-amber-800`)
  - Primary Action / Active Filter: Blue (`bg-blue-600 text-white`)
  - Source Provenance Tag: Indigo (`bg-indigo-50 text-indigo-700`)
  - Neutral / Availability: Slate (`bg-slate-100 text-slate-700`)

# WP-UI-02 — Route & UI Inventory

| Route | Component | Status | Key Enterprise UI Features |
|---|---|---|---|
| `/login`, `/setup` | `AuthPage` | Complete | Single-user local auth & first-time setup |
| `/` | `DashboardPage` | Complete | 4 operational KPI cards, upcoming appointments, tasks, source distribution, recent interactions, WP-11C gated Cashflow shell |
| `/properties` | `PropertyListPage` | Complete | Quick Filter Chips, Column Customization (`localStorage`), Giá/m², Phường/Quận, Google Maps links, Source & Verification badges, sticky action column |
| `/properties/:id` | `PropertyDetailPage` | Complete | Full profile, 6-group verification, history, provenance, shortlist actions |
| `/shortlist` | `ShortlistPage` | Complete | Consulting shortlist, note editing, remove confirmation, soft-deleted badge |
| `/collection` | `CollectionHubPage` | Complete (Upgraded from Placeholder) | Unified entry hub to Import Wizard (`/collection/import`) and Duplicate Review (`/duplicates`) with OD-10A-02 safety notice |
| `/collection/import`, `/import` | `ImportWizardPage` | Complete | WP-10B 29-col Thiên Khôi preset, chunked import, SKIP existing `(source_id, source_code)` |
| `/duplicates` | `DuplicateReviewPage` | Complete | MEDIUM duplicate manual review queue |
| `/sources` | `SourceListPage` | Complete | Source profile CRUD |
| `/sources/:id` | `SourceDetailPage` | Complete | Source detail & linked properties |
| `/customers` | `CustomersPage` | Complete | Customer CRM list + inline detail + WP-05 follow-up tabs (interactions, appointments, tasks) |
| `/viewings` | `ViewingsPage` | Complete | WP-11B PropertyViewing list & status management |
| `/deals` | `DealsPage` | Complete | WP-11B Deal list & creation |
| `/deals/:id` | `DealDetailPage` | Complete | WP-11B Deal transitions (approved matrix), append-only history, related viewings |
| `/settings` | `SettingsPage` | Complete | WP-09 Manual backup, ZIP export/import, Safety Backup restore flow |
| `/settings/account` | `AccountSettingsPage` | Complete | Local account password/profile management |

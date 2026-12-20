# WP-UI-02 — Dashboard Cashflow Section & WP-11C Dependencies

## Current State
The Enterprise Dashboard (`/`) includes a dedicated **Dòng tiền & Hoa hồng (Cashflow)** section shell that explicitly displays a truthful dependency/empty state (`Chờ triển khai WP-11C — Quản lý Hoa hồng & Sổ Thu Chi`).

- **Zero fabricated numbers:** No mock revenue, mock expenses, or mock charts are rendered.
- **Zero premature backend changes:** No financial tables, migrations, or API endpoints were created in WP-UI-02.

## Required Backend & Data Dependencies for WP-11C
To activate the Cashflow section in WP-11C, the following approved WP-11A domain entities and APIs are required:

1. **Database Tables (WP-11C):**
   - `commission_receipts` (linked to `deals.id`, tracking actual received commission installments and `split_out_vnd`).
   - `financial_transactions` (brokerage income/expense ledger with nullable `deal_id` and `property_id`, excluding client deposit references per OD-11A-04).
2. **Backend API Endpoints (WP-11C):**
   - `GET /api/v1/finance/summary` returning:
     - `actualReceivedCommissionVnd` (sum of confirmed `commission_receipts`, never counting expected commission or deposits).
     - `actualExpensesVnd` (sum of brokerage operating expenses, no double-counting).
     - `netCashflowVnd` (`actualReceivedCommissionVnd - actualExpensesVnd`).
     - `outstandingCommissionVnd` (agreed commission minus received installments on active/completed deals).
   - `GET /api/v1/finance/transactions?limit=5` for recent brokerage financial transactions.
   - `GET /api/v1/finance/cashflow-series?range=30d|90d|12m` for the Cashflow chart.

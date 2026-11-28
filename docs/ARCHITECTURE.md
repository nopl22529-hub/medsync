# MedSync Architecture

## Folder structure

```
medsync/
├── docker-compose.yml          # db (PostgreSQL) + backend + frontend
├── .env.example                # root secret (SECRET_KEY)
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example            # DATABASE_URL, SECRET_KEY, CORS, SEED_DEMO
│   ├── alembic.ini + alembic/  # migrations (create_all also runs on startup for dev)
│   ├── tests/test_api.py       # end-to-end API tests (7 tests)
│   └── app/
│       ├── main.py             # FastAPI app, CORS, router mounting, seed on startup
│       ├── config.py           # settings from env
│       ├── database.py         # engine/session/Base
│       ├── models.py           # all SQLAlchemy models (see schema below)
│       ├── schemas.py          # Pydantic request/response models (validation)
│       ├── security.py         # password hashing + JWT access/refresh
│       ├── deps.py             # current_user, require_roles (RBAC), audit()
│       ├── services.py         # matching score, baseline forecast, redistribution, notify
│       ├── seed.py             # simulated demo data (is_demo=true)
│       └── routers/
│           ├── auth.py         # register / login / refresh / me / change-password
│           ├── admin.py        # Super Admin approvals + own-org profile
│           ├── catalog.py      # products, supplier offers, marketplace search
│           ├── inventory.py    # batches, adjust + movements, low-stock/expiry alerts
│           ├── orders.py       # purchase orders, status workflow, receipt→inventory, ratings
│           ├── blood.py        # units, availability, requests + manual review
│           └── insights.py     # notifications, AI forecast/transfers, analytics overview
└── frontend/
    ├── Dockerfile              # Vite build → nginx
    ├── package.json            # React TS, Tailwind, Lucide, Recharts, i18next
    └── src/
        ├── main.tsx / App.tsx  # routing + protected layout
        ├── index.css           # design system (navy/teal/cyan)
        ├── i18n/index.ts       # en/ar + dir switching (RTL)
        ├── lib/api.ts          # axios + token interceptor
        ├── lib/auth.tsx        # auth context
        ├── components/Layout.tsx  # role-based sidebar, StatCard, states
        └── pages/
            ├── Auth.tsx        # login + org registration
            ├── Core.tsx        # dashboard, inventory, products/offers, marketplace, orders
            └── Extra.tsx       # blood, AI insights, notifications, admin approvals, profile
```

## Roles & permissions (RBAC)

| Role | Key permissions |
|---|---|
| `super_admin` | Approve/reject organizations, platform analytics, all-org visibility |
| `hospital_admin` | Own inventory, marketplace + orders, blood requests, forecasts |
| `pharmacy_manager` | Own inventory, marketplace + orders, forecasts, redistribution |
| `pharma_manager` | Products, offers, incoming orders, own inventory |
| `supplier_manager` | Offers, incoming orders (accept/reject/ship/deliver), own inventory |
| `bloodbank_admin` | Blood units, review blood requests (accept only if stock suffices) |

Organization isolation: business queries filter by the caller's `organization_id`.
Deliberate cross-org reads: marketplace offer search and blood availability.

## Database schema (normalized PostgreSQL; SQLite-compatible for dev)

All tables have `id` PK and `created_at`/`updated_at` where mutable. FKs are
indexed. Check/unique constraints guard quantities, prices, and ratings.

| Table | Purpose / key columns |
|---|---|
| `organizations` | name, type (hospital/pharmacy/pharma_company/supplier/blood_bank), status (pending/approved/rejected/suspended), license_no UNIQUE, city, is_demo |
| `users` | email UNIQUE, hashed_password, full_name, role, organization_id FK (null for super_admin), is_active, is_demo |
| `products` | name, generic_name, category, unit, manufacturer_org_id FK, is_demo |
| `supplier_offers` | supplier_org_id FK, product_id FK, price ≥0, quantity_available ≥0, delivery_days; UNIQUE(supplier, product) |
| `inventory` | organization_id FK, product_id FK, batch_number, quantity ≥0, expiry_date, reorder_level, unit_cost; UNIQUE(org, product, batch) |
| `stock_movements` | inventory_id FK, change_qty, reason (receipt/issue/adjustment/transfer_in/out), ref_type/ref_id, created_by |
| `consumption_records` | organization_id, product_id, date, quantity_used (forecast input) |
| `purchase_orders` | buyer_org_id FK, supplier_org_id FK, status (pending→accepted→shipped→delivered→confirmed / rejected / cancelled), total_amount |
| `order_items` | order_id FK, product_id FK, quantity >0, unit_price (price snapshot at order time) |
| `deliveries` | order_id UNIQUE FK, status, tracking_note, eta_days |
| `supplier_ratings` | supplier_org_id, buyer_org_id, order_id, rating 1–5 |
| `blood_units` | bloodbank_org_id FK, blood_group (A±/B±/AB±/O±), units ≥0, expiry_date, batch_code |
| `blood_requests` | hospital_org_id FK, bloodbank_org_id FK (nullable = broadcast), blood_group, units_needed, urgency, status (pending/accepted/rejected/fulfilled/cancelled), reviewed_by |
| `notifications` | organization_id FK, user_id FK?, type, title, body, is_read |
| `predictions` | organization_id, product_id, horizon_days, predicted_demand, current_stock, shortage_risk (low/medium/high), recommended_order_qty, model_label, is_simulated |
| `stock_transfers` | from_org_id, to_org_id, product_id, quantity, batch_number, status (suggested/approved/rejected/completed), is_simulated |
| `audit_logs` | user_id, organization_id, action, entity, entity_id, detail |

Entity relationships: Organization 1—N Users/Inventory/Offers/Orders/Blood;
Product 1—N Offers/Inventory/OrderItems/Predictions; PurchaseOrder 1—N
OrderItems, 1—1 Delivery; BloodBank (Organization) 1—N BloodUnits/Requests.

## Workflows

- **A Pharmacy procurement:** low stock → marketplace search → compare scores →
  order (pending) → supplier accepts/ships/delivers → buyer confirms →
  inventory + stock movement auto-created, supplier stock decremented → rate.
- **B Shortage prediction:** 28-day moving-average forecast → risk + recommended
  qty → notification → human decides (order or redistribution).
- **C Blood request:** hospital requests → blood banks notified → admin reviews
  (accept blocked if insufficient units) → status + notification. No auto-allocation.
- **D Redistribution:** excess (>3× reorder, not expiring <14d) vs shortage
  (≤ reorder) → suggestion → approval → stock moves with movements on both sides.

## AI honesty

- Forecasting: `baseline-moving-average-v1` over `consumption_records`
  (fallback: reorder-level heuristic). `is_simulated=true` whenever demo
  history is used or history is absent.
- Matching: transparent weighted score (price 40 / availability 25 /
  delivery 20 / reliability 15) with per-factor breakdown in the API response.
- Redistribution: deterministic rule-based suggestions.
- Nothing executes without an authenticated human action.

## Phases delivered in this MVP

1. Structure, DB, auth, org registration + approval, role dashboards ✅
2. Hospital/pharmacy inventory, products, batches, expiry/low-stock ✅
3. Suppliers/pharma offers, marketplace comparison, purchase orders ✅
4. Blood banks/requests, notifications ✅
5. Baseline AI: forecast, matching, redistribution ✅
6. Tests (pytest), responsive UI, docs, initial Alembic migration
   (`8831d342252a`, verified upgrade creates all 17 tables) ✅
   (extend later: dual-approval transfers, richer ML models)

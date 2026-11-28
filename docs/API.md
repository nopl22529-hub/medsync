# MedSync API Reference

Base: `/api/v1` · Auth: `Authorization: Bearer <access_token>` · Live docs: `/docs` (Swagger) · Health: `GET /health`

## Auth
- `POST /auth/register` — create org (status=pending) + first user (role from org type)
- `POST /auth/login` — `{email, password}` → `{access_token, refresh_token}` (403 while org pending)
- `POST /auth/refresh` — `{refresh_token}` → new token pair
- `GET /auth/me` — current user
- `POST /auth/change-password` — `{current_password, new_password}`

## Organizations / Admin
- `GET /admin/organizations?status=` (super_admin) · `POST /admin/organizations/{id}/approve|reject`
- `GET|PATCH /organizations/me` — own org profile

## Catalog & Marketplace
- `GET /products?q=` · `POST /products` (pharma/supplier) · `PATCH /products/{id}` (own only)
- `GET /offers/mine` · `POST /offers` (upsert own offer)
- `GET /marketplace/search?q=&product_id=&needed_qty=` → scored offers + `recommended_offer_id`

## Inventory
- `GET|POST /inventory` · `PATCH /inventory/{id}` · `POST /inventory/{id}/adjust` `{change_qty, reason}`
- `GET /inventory/{id}/movements` · `GET /inventory/alerts/summary`

## Orders
- `GET|POST /orders` (create from active offers; prices snapshotted)
- `GET /orders/{id}` (items + delivery)
- `POST /orders/{id}/status` `{status}` — supplier: accept/reject/ship/deliver; buyer: confirm (auto-inventory)
- `POST /orders/{id}/rate` `{rating 1-5, comment}` (buyer, after confirm)

## Blood
- `GET /blood/compatibility` (informational) · `GET|POST /blood/units` · `PATCH /blood/units/{id}` (blood bank)
- `GET /blood/availability?blood_group=` (cross-org search)
- `POST /blood/requests` (hospital) · `GET /blood/requests` · `POST /blood/requests/{id}/review` `{accept}` (blood bank; accept requires sufficient units)

## AI & Analytics
- `POST /ai/forecast/{product_id}?horizon_days=30` · `GET /ai/predictions`
- `POST /ai/redistribution/suggest` · `GET /ai/transfers` · `POST /ai/transfers/{id}/decide` `{approve}`
- `GET /analytics/overview` (role-scoped: platform vs organization)
- `GET /notifications` · `POST /notifications/{id}/read`

Errors return `{detail: "..."}` with 400/401/403/404 as appropriate. All list
endpoints are organization-filtered except marketplace search and blood
availability, by design.

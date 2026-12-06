"""End-to-end API tests on a temp SQLite DB (seeded demo data)."""
import os

os.environ["DATABASE_URL"] = "sqlite:///./test_medsync.db"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["SEED_DEMO"] = "true"  # tests run against the seeded demo dataset

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as c:
        yield c
    Base.metadata.drop_all(bind=engine)


def login(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Demo1234!"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_health(client):
    assert client.get("/health").json()["status"] == "ok"


def test_demo_login_and_me(client):
    h = login(client, "pharmacy1@medsync.demo")
    me = client.get("/api/v1/auth/me", headers=h).json()
    assert me["role"] == "pharmacy_manager" and me["is_demo"] is True


def test_org_isolation_inventory(client):
    h1 = login(client, "pharmacy1@medsync.demo")
    h2 = login(client, "pharmacy2@medsync.demo")
    inv1 = client.get("/api/v1/inventory", headers=h1).json()
    inv2 = client.get("/api/v1/inventory", headers=h2).json()
    assert inv1 and inv2
    assert {i["organization_id"] for i in inv1}.isdisjoint({i["organization_id"] for i in inv2})


def test_marketplace_and_order_flow(client):
    pharm = login(client, "pharmacy1@medsync.demo")
    found = client.get("/api/v1/marketplace/search", headers=pharm, params={"q": "Paracetamol"}).json()
    assert found["results"], "expected demo offers for Paracetamol"
    best = found["results"][0]
    order = client.post("/api/v1/orders", headers=pharm, json={
        "supplier_org_id": best["supplier_org_id"],
        "items": [{"product_id": best["product_id"], "quantity": 2}]}).json()
    assert order["status"] == "pending"
    # supplier of that org accepts (demo supplier accounts map by org order)
    admin = login(client, "admin@medsync.demo")
    orgs = client.get("/api/v1/admin/organizations", headers=admin).json()
    supplier_org = next(o for o in orgs if o["id"] == best["supplier_org_id"])
    assert supplier_org["type"] in ("supplier", "pharma_company")


def test_blood_never_auto_allocated(client):
    hosp = login(client, "hospital1@medsync.demo")
    r = client.post("/api/v1/blood/requests", headers=hosp, json={
        "blood_group": "O+", "units_needed": 1, "urgency": "urgent"})
    assert r.status_code == 201
    assert r.json()["status"] == "pending"  # waits for human review


def test_forecast_labeled_simulated(client):
    pharm = login(client, "pharmacy1@medsync.demo")
    products = client.get("/api/v1/products", headers=pharm).json()
    pred = client.post(f"/api/v1/ai/forecast/{products[0]['id']}", headers=pharm).json()
    assert pred["is_simulated"] is True
    assert pred["model_label"] == "baseline-moving-average-v1"


def test_register_pending_then_approve(client):
    r = client.post("/api/v1/auth/register", json={
        "organization_name": "Test Clinic Pharmacy", "organization_type": "pharmacy",
        "full_name": "Test User", "email": "testuser@example.com", "password": "TestPass123!"})
    assert r.status_code == 201
    blocked = client.post("/api/v1/auth/login", json={"email": "testuser@example.com", "password": "TestPass123!"})
    assert blocked.status_code == 403  # pending approval
    admin = login(client, "admin@medsync.demo")
    pending = client.get("/api/v1/admin/organizations", headers=admin, params={"status": "pending"}).json()
    org = next(o for o in pending if o["name"] == "Test Clinic Pharmacy")
    assert client.post(f"/api/v1/admin/organizations/{org['id']}/approve", headers=admin).status_code == 200
    ok = client.post("/api/v1/auth/login", json={"email": "testuser@example.com", "password": "TestPass123!"})
    assert ok.status_code == 200


def test_stock_board_need_and_surplus(client):
    hosp = login(client, "hospital1@medsync.demo")
    pharm = login(client, "pharmacy1@medsync.demo")
    # Hospital posts a need (only medicine name + quantity required)
    need = client.post("/api/v1/stock-board", headers=hosp, json={
        "kind": "need", "item_name": "Insulin Glargine", "quantity": 50, "urgency": "urgent"})
    assert need.status_code == 201, need.text
    need = need.json()
    assert need["kind"] == "need" and need["status"] == "open" and need["is_mine"] is True
    # Pharmacy posts a surplus of the same medicine
    surplus = client.post("/api/v1/stock-board", headers=pharm, json={
        "kind": "surplus", "item_name": "Insulin Glargine", "quantity": 30})
    assert surplus.status_code == 201, surplus.text
    # Board is cross-org: pharmacy sees the hospital's need
    board = client.get("/api/v1/stock-board", headers=pharm).json()
    ids = {p["id"] for p in board}
    assert need["id"] in ids and surplus.json()["id"] in ids
    need_seen = next(p for p in board if p["id"] == need["id"])
    assert need_seen["is_mine"] is False and need_seen["org_name"]
    # Kind + text filters
    needs_only = client.get("/api/v1/stock-board", headers=pharm, params={"kind": "need"}).json()
    assert all(p["kind"] == "need" for p in needs_only)
    searched = client.get("/api/v1/stock-board", headers=pharm, params={"q": "insulin"}).json()
    assert {p["id"] for p in searched} >= {need["id"]}
    # Only the owner can close; closed posts leave the board
    forbidden = client.post(f"/api/v1/stock-board/{need['id']}/close", headers=pharm)
    assert forbidden.status_code == 403
    closed = client.post(f"/api/v1/stock-board/{need['id']}/close", headers=hosp)
    assert closed.status_code == 200 and closed.json()["status"] == "closed"
    board_after = client.get("/api/v1/stock-board", headers=pharm).json()
    assert need["id"] not in {p["id"] for p in board_after}
    mine = client.get("/api/v1/stock-board/mine", headers=hosp).json()
    assert any(p["id"] == need["id"] and p["status"] == "closed" for p in mine)


def test_stock_board_inventory_matches(client):
    supplier = login(client, "supplier1@medsync.demo")
    hosp1 = login(client, "hospital1@medsync.demo")
    hosp2 = login(client, "hospital2@medsync.demo")
    pharm1 = login(client, "pharmacy1@medsync.demo")
    pharm2 = login(client, "pharmacy2@medsync.demo")
    org = lambda h: client.get("/api/v1/auth/me", headers=h).json()["organization_id"]

    # Fresh product so seeded random inventory cannot interfere.
    product = client.post("/api/v1/products", headers=supplier, json={
        "name": "Test Match Medicine 10mg", "generic_name": "Testmatchin", "unit": "tablet"})
    assert product.status_code == 201, product.text
    pid = product.json()["id"]

    # Pharmacy 1 holds surplus: 100 in stock, reorder level 20 -> surplus 80.
    r = client.post("/api/v1/inventory", headers=pharm1, json={
        "product_id": pid, "batch_number": "TM-SURPLUS", "quantity": 100,
        "reorder_level": 20, "manufacturing_date": "2026-01-15", "expiry_date": "2027-06-01"})
    assert r.status_code == 201, r.text
    assert r.json()["manufacturing_date"] == "2026-01-15"
    # Pharmacy 2 has even more, but EXPIRED -> must not count as surplus.
    r = client.post("/api/v1/inventory", headers=pharm2, json={
        "product_id": pid, "batch_number": "TM-EXPIRED", "quantity": 500,
        "reorder_level": 20, "expiry_date": "2020-01-01"})
    assert r.status_code == 201, r.text
    # Hospital 2 is running low: 5 in stock, reorder level 20 -> shortage 15.
    r = client.post("/api/v1/inventory", headers=hosp2, json={
        "product_id": pid, "batch_number": "TM-LOW", "quantity": 5,
        "reorder_level": 20, "expiry_date": "2027-06-01"})
    assert r.status_code == 201, r.text

    # Hospital 1 posts a need with different casing/spacing (name normalization).
    need = client.post("/api/v1/stock-board", headers=hosp1, json={
        "kind": "need", "item_name": "test match  medicine 10mg", "quantity": 40})
    assert need.status_code == 201, need.text
    need = need.json()
    match_orgs = {m["organization_id"]: m for m in need["matches"]}
    assert org(pharm1) in match_orgs, need["matches"]
    assert match_orgs[org(pharm1)]["surplus_quantity"] == 80
    assert match_orgs[org(pharm1)]["total_quantity"] == 100
    assert match_orgs[org(pharm1)]["nearest_expiry"] == "2027-06-01"
    assert org(pharm2) not in match_orgs  # expired stock excluded
    assert org(hosp1) not in match_orgs   # never match your own org

    # Matches also appear on the cross-org board.
    board = client.get("/api/v1/stock-board", headers=pharm1).json()
    board_need = next(p for p in board if p["id"] == need["id"])
    assert any(m["organization_id"] == org(pharm1) and m["surplus_quantity"] == 80
               for m in board_need["matches"])

    # Surplus posts are cross-checked the other way: who is running low.
    surplus = client.post("/api/v1/stock-board", headers=pharm1, json={
        "kind": "surplus", "item_name": "Test Match Medicine 10mg", "quantity": 30})
    assert surplus.status_code == 201, surplus.text
    low_orgs = {m["organization_id"]: m for m in surplus.json()["matches"]}
    assert org(hosp2) in low_orgs, surplus.json()["matches"]
    assert low_orgs[org(hosp2)]["shortage_quantity"] == 15
    assert org(pharm1) not in low_orgs


def test_stock_board_any_item_categories(client):
    """The board is not limited to medicines: blood, supplies, equipment
    and other items post and list normally, with an optional category."""
    hosp = login(client, "hospital1@medsync.demo")
    pharm = login(client, "pharmacy1@medsync.demo")

    # Blood need: item name carries the blood type, quantity is in units.
    blood = client.post("/api/v1/stock-board", headers=hosp, json={
        "kind": "need", "item_name": "دم A+", "category": "blood",
        "quantity": 4, "urgency": "emergency"})
    assert blood.status_code == 201, blood.text
    blood = blood.json()
    assert blood["item_name"] == "دم A+" and blood["category"] == "blood"
    assert blood["matches"] == []  # non-catalog item: no inventory matches

    # Supplies surplus (a syringe, not a medicine).
    syringes = client.post("/api/v1/stock-board", headers=pharm, json={
        "kind": "surplus", "item_name": "حقنة 5 مل", "category": "supplies",
        "quantity": 200})
    assert syringes.status_code == 201, syringes.text
    assert syringes.json()["category"] == "supplies"

    # Equipment need.
    device = client.post("/api/v1/stock-board", headers=hosp, json={
        "kind": "need", "item_name": "جهاز قياس ضغط", "category": "equipment",
        "quantity": 2})
    assert device.status_code == 201, device.text
    assert device.json()["category"] == "equipment"

    # Category is optional and defaults to medicine.
    plain = client.post("/api/v1/stock-board", headers=hosp, json={
        "kind": "need", "item_name": "Paracetamol 500mg", "quantity": 10})
    assert plain.status_code == 201, plain.text
    assert plain.json()["category"] == "medicine"

    # Unknown categories are rejected.
    bad = client.post("/api/v1/stock-board", headers=hosp, json={
        "kind": "need", "item_name": "شيء ما", "category": "food", "quantity": 1})
    assert bad.status_code == 422

    # All item types show on the cross-org board and are searchable by name.
    board = client.get("/api/v1/stock-board", headers=pharm).json()
    by_id = {p["id"]: p for p in board}
    for post in (blood, syringes.json(), device.json(), plain.json()):
        assert post["id"] in by_id
        assert by_id[post["id"]]["category"] == post["category"]
    searched = client.get("/api/v1/stock-board", headers=pharm,
                          params={"q": "حقنة"}).json()
    assert syringes.json()["id"] in {p["id"] for p in searched}

"""Demo seed — ALL records are simulated (is_demo=True). No real patient or
organization data. Demo password for every account: Demo1234!"""
import random
from datetime import date, timedelta

from sqlalchemy.orm import Session

from .models import (
    BloodRequest, BloodUnit, ConsumptionRecord, InventoryItem, OrderItem,
    Organization, OrgStatus, OrgType, Product, PurchaseOrder, Role,
    StockMovement, SupplierOffer, SupplierRating, User,
)
from .security import hash_password

DEMO_PASSWORD = "Demo1234!"

PRODUCTS = [
    ("Paracetamol 500mg", "Acetaminophen", "Analgesic", "tablet"),
    ("Ibuprofen 400mg", "Ibuprofen", "Analgesic", "tablet"),
    ("Amoxicillin 500mg", "Amoxicillin", "Antibiotic", "capsule"),
    ("Ceftriaxone 1g", "Ceftriaxone", "Antibiotic", "vial"),
    ("Insulin Glargine 100IU/ml", "Insulin glargine", "Antidiabetic", "pen"),
    ("Metformin 850mg", "Metformin", "Antidiabetic", "tablet"),
    ("Omeprazole 20mg", "Omeprazole", "GI", "capsule"),
    ("Salbutamol Inhaler", "Salbutamol", "Respiratory", "inhaler"),
    ("Amlodipine 5mg", "Amlodipine", "Cardiovascular", "tablet"),
    ("Atorvastatin 20mg", "Atorvastatin", "Cardiovascular", "tablet"),
    ("Normal Saline 500ml", "Sodium chloride 0.9%", "IV Fluid", "bag"),
    ("Dextrose 5% 500ml", "Glucose", "IV Fluid", "bag"),
    ("Surgical Gloves (M)", "Latex gloves", "Consumable", "box"),
    ("Syringe 5ml", "Disposable syringe", "Consumable", "unit"),
    ("Face Mask Surgical", "Surgical mask", "Consumable", "box"),
    ("Vitamin D3 1000IU", "Cholecalciferol", "Supplement", "tablet"),
    ("Iron Supplement", "Ferrous sulfate", "Supplement", "tablet"),
    ("Azithromycin 250mg", "Azithromycin", "Antibiotic", "tablet"),
    ("Hydrocortisone Cream", "Hydrocortisone", "Dermatology", "tube"),
    ("Loratadine 10mg", "Loratadine", "Antihistamine", "tablet"),
    ("Epinephrine 1mg/ml", "Epinephrine", "Emergency", "ampoule"),
    ("Oxygen Mask Adult", "Oxygen mask", "Respiratory", "unit"),
]


def _org(db, name, otype, city):
    org = Organization(name=name, type=otype, status=OrgStatus.approved, city=city,
                       license_no=f"DEMO-{name[:4].upper()}-{random.randint(1000, 9999)}",
                       email=f"contact@{name.lower().replace(' ', '')}.demo", is_demo=True)
    db.add(org)
    db.flush()
    return org


def _user(db, email, name, role, org_id):
    u = User(email=email, hashed_password=hash_password(DEMO_PASSWORD), full_name=name,
             role=role, organization_id=org_id, is_demo=True)
    db.add(u)
    db.flush()
    return u


def seed(db: Session):
    if db.query(User).filter(User.email == "admin@medsync.demo").first():
        return
    random.seed(42)
    _user(db, "admin@medsync.demo", "MedSync Super Admin (Demo)", Role.super_admin, None)

    hospitals = [_org(db, f"Demo Hospital {i}", OrgType.hospital, c)
                 for i, c in enumerate(["Cairo", "Alexandria", "Giza"], 1)]
    pharmacies = [_org(db, f"Demo Pharmacy {i}", OrgType.pharmacy, c)
                  for i, c in enumerate(["Cairo", "Mansoura", "Tanta", "Assiut", "Luxor"], 1)]
    pharmas = [_org(db, f"Demo Pharma Co {i}", OrgType.pharma_company, "Cairo") for i in range(1, 4)]
    suppliers = [_org(db, f"Demo Supplier {i}", OrgType.supplier, c)
                 for i, c in enumerate(["Cairo", "Giza", "Alexandria", "Mansoura", "Tanta"], 1)]
    bloodbanks = [_org(db, f"Demo Blood Bank {i}", OrgType.blood_bank, c)
                  for i, c in enumerate(["Cairo", "Alexandria"], 1)]

    for i, o in enumerate(hospitals, 1):
        _user(db, f"hospital{i}@medsync.demo", f"Hospital Admin {i} (Demo)", Role.hospital_admin, o.id)
    for i, o in enumerate(pharmacies, 1):
        _user(db, f"pharmacy{i}@medsync.demo", f"Pharmacy Manager {i} (Demo)", Role.pharmacy_manager, o.id)
    for i, o in enumerate(pharmas, 1):
        _user(db, f"pharma{i}@medsync.demo", f"Pharma Manager {i} (Demo)", Role.pharma_manager, o.id)
    for i, o in enumerate(suppliers, 1):
        _user(db, f"supplier{i}@medsync.demo", f"Supplier Manager {i} (Demo)", Role.supplier_manager, o.id)
    for i, o in enumerate(bloodbanks, 1):
        _user(db, f"bloodbank{i}@medsync.demo", f"Blood Bank Admin {i} (Demo)", Role.bloodbank_admin, o.id)

    products = []
    for idx, (name, generic, cat, unit) in enumerate(PRODUCTS):
        p = Product(name=name, generic_name=generic, category=cat, unit=unit,
                    manufacturer_org_id=pharmas[idx % 3].id, is_demo=True)
        db.add(p)
        products.append(p)
    db.flush()

    # Supplier + pharma offers (marketplace)
    sellers = suppliers + pharmas
    for s_idx, seller in enumerate(sellers):
        for p in random.sample(products, 14):
            db.add(SupplierOffer(supplier_org_id=seller.id, product_id=p.id,
                                 price=round(random.uniform(5, 220), 2),
                                 quantity_available=random.randint(20, 800),
                                 delivery_days=random.randint(1, 7), is_demo=True))

    # Inventory for hospitals + pharmacies (some low, some expiring, some excess)
    buyers = hospitals + pharmacies
    for org in buyers:
        for p in random.sample(products, 12):
            qty = random.choice([3, 8, 25, 60, 120, 300])
            item = InventoryItem(organization_id=org.id, product_id=p.id,
                                 batch_number=f"B-{org.id}-{p.id}",
                                 quantity=qty, reorder_level=20,
                                 expiry_date=date.today() + timedelta(days=random.choice([10, 45, 120, 300])),
                                 unit_cost=round(random.uniform(3, 150), 2), is_demo=True)
            db.add(item)
            db.flush()
            db.add(StockMovement(inventory_id=item.id, change_qty=qty, reason="receipt"))
            for d in range(28):
                db.add(ConsumptionRecord(organization_id=org.id, product_id=p.id,
                                         date=date.today() - timedelta(days=d),
                                         quantity_used=random.randint(1, 9), is_demo=True))

    # Sample orders + ratings
    for i in range(6):
        buyer, seller = pharmacies[i % 5], suppliers[i % 5]
        order = PurchaseOrder(buyer_org_id=buyer.id, supplier_org_id=seller.id,
                              status=["pending", "accepted", "confirmed"][i % 3], is_demo=True)
        db.add(order)
        db.flush()
        total = 0
        for p in random.sample(products, 2):
            offer = db.query(SupplierOffer).filter(
                SupplierOffer.supplier_org_id == seller.id, SupplierOffer.product_id == p.id).first()
            price = offer.price if offer else 10.0
            qty = random.randint(5, 40)
            db.add(OrderItem(order_id=order.id, product_id=p.id, quantity=qty, unit_price=price))
            total += price * qty
        order.total_amount = round(total, 2)
        db.add(SupplierRating(supplier_org_id=seller.id, buyer_org_id=buyer.id,
                              rating=random.choice([3.5, 4.0, 4.5, 5.0]),
                              comment="Demo rating (simulated)."))

    # Blood units + requests
    groups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]
    for bb in bloodbanks:
        for g in groups:
            db.add(BloodUnit(bloodbank_org_id=bb.id, blood_group=g,
                             units=random.randint(1, 25),
                             expiry_date=date.today() + timedelta(days=random.randint(5, 35)),
                             batch_code=f"BB-{bb.id}-{g}", is_demo=True))
    for i, h in enumerate(hospitals):
        db.add(BloodRequest(hospital_org_id=h.id, bloodbank_org_id=bloodbanks[i % 2].id,
                            blood_group=random.choice(groups), units_needed=random.randint(1, 4),
                            urgency=random.choice(["normal", "urgent"]), is_demo=True))
    db.commit()

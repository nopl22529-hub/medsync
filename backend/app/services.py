"""Business services: notifications, supplier matching, baseline forecasting,
redistribution suggestions. All AI output is a *suggestion* requiring human
approval. Forecasts on demo/synthetic history are labeled simulated and are
NOT clinically validated."""
from datetime import date, timedelta
from statistics import mean

from sqlalchemy import func
from sqlalchemy.orm import Session

from .models import (
    ConsumptionRecord, InventoryItem, Invite, Notification, Organization,
    OrgType, Prediction, Role, StockTransfer, SupplierOffer, SupplierRating,
    User,
)

# Informational red-cell compatibility (donor -> recipients it can serve).
# Shown to humans only; the system never auto-allocates blood.
BLOOD_COMPATIBILITY = {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
}


def notify(db: Session, org_id: int, ntype: str, title: str, body: str = "", user_id=None):
    db.add(Notification(organization_id=org_id, user_id=user_id, type=ntype, title=title, body=body))


# Standard workspace role granted to a user based on their organization's type.
ROLE_BY_ORG_TYPE = {
    OrgType.hospital: Role.hospital_admin,
    OrgType.pharmacy: Role.pharmacy_manager,
    OrgType.pharma_company: Role.pharma_manager,
    OrgType.supplier: Role.supplier_manager,
    OrgType.blood_bank: Role.bloodbank_admin,
}


def role_for_org_type(org_type) -> Role:
    return ROLE_BY_ORG_TYPE[OrgType(org_type)]


def attach_pending_invite(db: Session, user: User) -> bool:
    """If the user has no organization and a pending team invite matches
    their email, join that organization as a member. Returns True if
    attached. Caller commits."""
    if user.organization_id is not None or user.role == Role.super_admin:
        return False
    invite = db.query(Invite).filter(
        func.lower(Invite.email) == user.email.lower(),
        Invite.status == "pending").order_by(Invite.created_at).first()
    if invite is None:
        return False
    org = db.get(Organization, invite.org_id)
    if org is None:
        return False
    user.organization_id = org.id
    user.role = role_for_org_type(org.type)
    user.org_role = "member"
    invite.status = "accepted"
    notify(db, org.id, "team", "New team member joined",
           f"{user.full_name} ({user.email}) joined your organization.")
    return True


def supplier_rating_stats(db: Session, supplier_org_id: int) -> tuple[float | None, int]:
    """(average stars or None when unrated, number of ratings)."""
    avg, count = db.query(func.avg(SupplierRating.rating), func.count(SupplierRating.id)).filter(
        SupplierRating.supplier_org_id == supplier_org_id).one()
    return (round(float(avg), 2) if avg else None), int(count or 0)


def supplier_avg_rating(db: Session, supplier_org_id: int) -> float:
    avg, _ = supplier_rating_stats(db, supplier_org_id)
    return avg if avg is not None else 3.0  # neutral prior when unrated


def match_score(db: Session, offer: SupplierOffer, needed_qty: int = 1) -> dict:
    """Transparent weighted score 0-100: price 40, availability 25,
    delivery 20, reliability (rating) 15. Lower price/faster = better."""
    peers = db.query(SupplierOffer).filter(
        SupplierOffer.product_id == offer.product_id, SupplierOffer.is_active.is_(True)).all()
    prices = [p.price for p in peers] or [offer.price]
    lo, hi = min(prices), max(prices)
    price_score = 100.0 if hi == lo else 100 * (hi - offer.price) / (hi - lo)
    avail_score = 100.0 if offer.quantity_available >= needed_qty else (
        100 * offer.quantity_available / needed_qty if needed_qty else 0)
    delivery_score = max(0.0, 100 - offer.delivery_days * 10)
    # Reliability (15% weight): average buyer stars scaled to 0-100
    # (avg/5*100). Unrated suppliers keep the neutral 3.0 prior.
    avg_rating, ratings_count = supplier_rating_stats(db, offer.supplier_org_id)
    rating = avg_rating if avg_rating is not None else 3.0
    rating_score = rating / 5 * 100
    total = 0.40 * price_score + 0.25 * avail_score + 0.20 * delivery_score + 0.15 * rating_score
    return {
        "offer_id": offer.id, "supplier_org_id": offer.supplier_org_id,
        "product_id": offer.product_id, "price": offer.price,
        "quantity_available": offer.quantity_available,
        "delivery_days": offer.delivery_days, "rating": rating,
        "supplier_rating": avg_rating, "supplier_ratings_count": ratings_count,
        "score": round(total, 1),
        "breakdown": {"price": round(price_score, 1), "availability": round(avail_score, 1),
                      "delivery": round(delivery_score, 1), "reliability": round(rating_score, 1)},
    }


def forecast_for(db: Session, org_id: int, product_id: int, horizon_days: int = 30) -> Prediction:
    """Baseline: 28-day moving average of daily consumption x horizon.
    Falls back to reorder-level heuristic when no history exists."""
    since = date.today() - timedelta(days=28)
    rows = db.query(ConsumptionRecord).filter(
        ConsumptionRecord.organization_id == org_id,
        ConsumptionRecord.product_id == product_id,
        ConsumptionRecord.date >= since).all()
    stock = db.query(func.coalesce(func.sum(InventoryItem.quantity), 0)).filter(
        InventoryItem.organization_id == org_id,
        InventoryItem.product_id == product_id).scalar() or 0
    simulated = any(r.is_demo for r in rows) or not rows
    if rows:
        daily = mean([r.quantity_used for r in rows])
        predicted = daily * horizon_days
    else:
        inv = db.query(InventoryItem).filter(
            InventoryItem.organization_id == org_id,
            InventoryItem.product_id == product_id).first()
        predicted = float(inv.reorder_level * 2) if inv else 0.0
    gap = predicted - stock
    risk = "high" if gap > 0 and stock < predicted * 0.5 else ("medium" if gap > 0 else "low")
    pred = Prediction(organization_id=org_id, product_id=product_id, horizon_days=horizon_days,
                      predicted_demand=round(predicted, 1), current_stock=int(stock),
                      shortage_risk=risk, recommended_order_qty=max(0, int(round(gap))),
                      is_simulated=simulated)
    db.add(pred)
    db.flush()
    return pred


def suggest_redistribution(db: Session) -> list[StockTransfer]:
    """Find orgs with excess (>3x reorder level, not expiring <14d) and orgs
    below reorder level for the same product. Creates *suggestions* only."""
    items = db.query(InventoryItem).filter(InventoryItem.quantity > 0).all()
    by_product: dict[int, list[InventoryItem]] = {}
    for it in items:
        by_product.setdefault(it.product_id, []).append(it)
    created = []
    soon = date.today() + timedelta(days=14)
    for product_id, group in by_product.items():
        excess = [g for g in group if g.quantity > g.reorder_level * 3
                  and (g.expiry_date is None or g.expiry_date > soon)]
        short = [g for g in group if g.quantity <= g.reorder_level]
        for e in excess:
            for s in short:
                if e.organization_id == s.organization_id:
                    continue
                qty = min(e.quantity - e.reorder_level * 2, s.reorder_level * 2 - s.quantity)
                if qty <= 0:
                    continue
                exists = db.query(StockTransfer).filter(
                    StockTransfer.from_org_id == e.organization_id,
                    StockTransfer.to_org_id == s.organization_id,
                    StockTransfer.product_id == product_id,
                    StockTransfer.status == "suggested").first()
                if exists:
                    continue
                t = StockTransfer(from_org_id=e.organization_id, to_org_id=s.organization_id,
                                  product_id=product_id, quantity=int(qty),
                                  batch_number=e.batch_number,
                                  reason="Excess stock at source, below reorder level at destination (baseline rule).",
                                  is_simulated=e.is_demo or s.is_demo)
                db.add(t)
                created.append(t)
    db.flush()
    return created


def low_stock_alerts(db: Session, org_id: int):
    rows = db.query(InventoryItem).filter(InventoryItem.organization_id == org_id).all()
    soon = date.today() + timedelta(days=30)
    return {
        "low_stock": [r.id for r in rows if r.quantity <= r.reorder_level],
        "expiring_soon": [r.id for r in rows if r.expiry_date and r.expiry_date <= soon],
    }

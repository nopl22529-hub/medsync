from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import (
    BloodUnit, InventoryItem, Notification, Organization, OrderStatus,
    Prediction, Product, PurchaseOrder, Role, StockMovement, StockTransfer,
    TransferStatus, User,
)
from ..schemas import NotificationOut, PredictionOut, TransferDecision, TransferOut
from ..services import forecast_for, notify, suggest_redistribution

router = APIRouter(tags=["insights"])


@router.get("/notifications", response_model=list[NotificationOut])
def notifications(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(Notification)
    if user.role != Role.super_admin:
        q = q.filter(Notification.organization_id == user.organization_id)
    return q.order_by(Notification.created_at.desc()).limit(100).all()


@router.post("/notifications/{nid}/read")
def mark_read(nid: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    n = db.get(Notification, nid)
    if not n or (user.role != Role.super_admin and n.organization_id != user.organization_id):
        raise HTTPException(404, "Notification not found")
    n.is_read = True
    db.commit()
    return {"ok": True}


@router.post("/ai/forecast/{product_id}", response_model=PredictionOut)
def run_forecast(product_id: int, horizon_days: int = 30, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    if user.organization_id is None:
        raise HTTPException(403, "Forecasts are per-organization")
    if not db.get(Product, product_id):
        raise HTTPException(404, "Product not found")
    pred = forecast_for(db, user.organization_id, product_id, horizon_days)
    if pred.shortage_risk == "high":
        notify(db, user.organization_id, "shortage_forecast", "Predicted shortage (baseline model)",
               f"Product {product_id}: predicted demand {pred.predicted_demand} vs stock {pred.current_stock}. "
               "Simulated/baseline estimate — human approval required before ordering.")
    audit(db, user, "run_forecast", "prediction", pred.id)
    db.commit()
    db.refresh(pred)
    return pred


@router.get("/ai/predictions", response_model=list[PredictionOut])
def predictions(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(Prediction)
    if user.role != Role.super_admin:
        q = q.filter(Prediction.organization_id == user.organization_id)
    return q.order_by(Prediction.created_at.desc()).limit(100).all()


@router.post("/ai/redistribution/suggest", response_model=list[TransferOut])
def suggest(db: Session = Depends(get_db), user: User = Depends(current_user)):
    created = suggest_redistribution(db)
    for t in created:
        notify(db, t.from_org_id, "transfer_suggestion", "Redistribution suggestion (approval required)",
               f"Suggested transfer of {t.quantity} units of product {t.product_id}. Nothing moves without approval.")
        notify(db, t.to_org_id, "transfer_suggestion", "Redistribution suggestion (approval required)",
               f"Suggested incoming transfer of {t.quantity} units of product {t.product_id}.")
    audit(db, user, "suggest_redistribution", "stock_transfer", None, f"{len(created)} suggestions")
    db.commit()
    return created


@router.get("/ai/transfers", response_model=list[TransferOut])
def transfers(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(StockTransfer)
    if user.role != Role.super_admin:
        q = q.filter((StockTransfer.from_org_id == user.organization_id)
                     | (StockTransfer.to_org_id == user.organization_id))
    return q.order_by(StockTransfer.created_at.desc()).limit(100).all()


@router.post("/ai/transfers/{transfer_id}/decide", response_model=TransferOut)
def decide(transfer_id: int, body: TransferDecision, db: Session = Depends(get_db),
           user: User = Depends(current_user)):
    t = db.get(StockTransfer, transfer_id)
    if not t:
        raise HTTPException(404, "Transfer not found")
    if user.role != Role.super_admin and user.organization_id not in (t.from_org_id, t.to_org_id):
        raise HTTPException(403, "Transfer involves other organizations")
    if t.status != TransferStatus.suggested:
        raise HTTPException(400, "Transfer already decided")
    if not body.approve:
        t.status = TransferStatus.rejected
        audit(db, user, "reject_transfer", "stock_transfer", t.id)
        db.commit()
        db.refresh(t)
        return t
    # Approved: move stock now (both orgs see the same record; either party's
    # approval is recorded in audit — tighten to dual-approval in production).
    src = db.query(InventoryItem).filter(
        InventoryItem.organization_id == t.from_org_id,
        InventoryItem.product_id == t.product_id,
        InventoryItem.batch_number == (t.batch_number or "")).first()
    if not src or src.quantity < t.quantity:
        raise HTTPException(400, "Source batch no longer has enough stock")
    src.quantity -= t.quantity
    db.add(StockMovement(inventory_id=src.id, change_qty=-t.quantity, reason="transfer_out",
                         ref_type="stock_transfer", ref_id=t.id, created_by_user_id=user.id))
    dst = db.query(InventoryItem).filter(
        InventoryItem.organization_id == t.to_org_id,
        InventoryItem.product_id == t.product_id,
        InventoryItem.batch_number == src.batch_number).first()
    if not dst:
        dst = InventoryItem(organization_id=t.to_org_id, product_id=t.product_id,
                            batch_number=src.batch_number, quantity=0,
                            expiry_date=src.expiry_date, unit_cost=src.unit_cost)
        db.add(dst)
        db.flush()
    dst.quantity += t.quantity
    db.add(StockMovement(inventory_id=dst.id, change_qty=t.quantity, reason="transfer_in",
                         ref_type="stock_transfer", ref_id=t.id, created_by_user_id=user.id))
    t.status = TransferStatus.completed
    audit(db, user, "complete_transfer", "stock_transfer", t.id)
    db.commit()
    db.refresh(t)
    return t


@router.get("/analytics/overview")
def overview(db: Session = Depends(get_db), user: User = Depends(current_user)):
    soon = date.today() + timedelta(days=30)
    if user.role == Role.super_admin:
        return {
            "scope": "platform",
            "total_organizations": db.query(func.count(Organization.id)).scalar(),
            "total_products": db.query(func.count(Product.id)).scalar(),
            "inventory_value": float(db.query(func.coalesce(func.sum(InventoryItem.quantity * InventoryItem.unit_cost), 0)).scalar()),
            "low_stock_products": db.query(func.count(InventoryItem.id)).filter(InventoryItem.quantity <= InventoryItem.reorder_level).scalar(),
            "expiring_products": db.query(func.count(InventoryItem.id)).filter(InventoryItem.expiry_date <= soon).scalar(),
            "active_orders": db.query(func.count(PurchaseOrder.id)).filter(PurchaseOrder.status.in_([OrderStatus.pending, OrderStatus.accepted, OrderStatus.shipped])).scalar(),
            "blood_units_total": db.query(func.coalesce(func.sum(BloodUnit.units), 0)).scalar(),
            "demo_data_present": True,
        }
    org = user.organization_id
    inv = db.query(InventoryItem).filter(InventoryItem.organization_id == org).all()
    return {
        "scope": "organization",
        "organization_id": org,
        "inventory_items": len(inv),
        "inventory_value": round(sum(i.quantity * i.unit_cost for i in inv), 2),
        "low_stock_products": sum(1 for i in inv if i.quantity <= i.reorder_level),
        "expiring_products": sum(1 for i in inv if i.expiry_date and i.expiry_date <= soon),
        "active_orders": db.query(func.count(PurchaseOrder.id)).filter(
            ((PurchaseOrder.buyer_org_id == org) | (PurchaseOrder.supplier_org_id == org)),
            PurchaseOrder.status.in_([OrderStatus.pending, OrderStatus.accepted, OrderStatus.shipped])).scalar(),
        "blood_units_total": db.query(func.coalesce(func.sum(BloodUnit.units), 0)).filter(BloodUnit.bloodbank_org_id == org).scalar(),
        "unread_notifications": db.query(func.count(Notification.id)).filter(
            Notification.organization_id == org, Notification.is_read.is_(False)).scalar(),
    }

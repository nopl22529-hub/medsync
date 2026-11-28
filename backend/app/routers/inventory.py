from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import InventoryItem, Product, Role, StockMovement, User
from ..schemas import InventoryAdjust, InventoryIn, InventoryOut
from ..services import notify

router = APIRouter(prefix="/inventory", tags=["inventory"])


def _own(db: Session, user: User, item_id: int) -> InventoryItem:
    item = db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(404, "Inventory item not found")
    if user.role != Role.super_admin and item.organization_id != user.organization_id:
        raise HTTPException(403, "Inventory belongs to another organization")
    return item


@router.get("", response_model=list[InventoryOut])
def list_inventory(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(InventoryItem)
    if user.role != Role.super_admin:
        q = q.filter(InventoryItem.organization_id == user.organization_id)
    return q.order_by(InventoryItem.expiry_date).limit(500).all()


@router.post("", response_model=InventoryOut, status_code=201)
def add_inventory(body: InventoryIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.role == Role.super_admin or user.organization_id is None:
        raise HTTPException(403, "Only organization users manage inventory")
    if not db.get(Product, body.product_id):
        raise HTTPException(404, "Product not found")
    item = InventoryItem(organization_id=user.organization_id, **body.model_dump())
    db.add(item)
    db.flush()
    db.add(StockMovement(inventory_id=item.id, change_qty=body.quantity, reason="receipt",
                         created_by_user_id=user.id))
    audit(db, user, "add_inventory", "inventory", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{item_id}", response_model=InventoryOut)
def update_inventory(item_id: int, body: InventoryIn, db: Session = Depends(get_db),
                     user: User = Depends(current_user)):
    item = _own(db, user, item_id)
    for k, v in body.model_dump().items():
        setattr(item, k, v)
    audit(db, user, "update_inventory", "inventory", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.post("/{item_id}/adjust", response_model=InventoryOut)
def adjust(item_id: int, body: InventoryAdjust, db: Session = Depends(get_db),
           user: User = Depends(current_user)):
    item = _own(db, user, item_id)
    new_qty = item.quantity + body.change_qty
    if new_qty < 0:
        raise HTTPException(400, "Adjustment would make quantity negative")
    item.quantity = new_qty
    db.add(StockMovement(inventory_id=item.id, change_qty=body.change_qty, reason=body.reason,
                         created_by_user_id=user.id))
    if item.quantity <= item.reorder_level:
        notify(db, item.organization_id, "low_stock", "Low stock alert",
               f"Inventory #{item.id} is at {item.quantity} (reorder level {item.reorder_level}).")
    audit(db, user, "adjust_inventory", "inventory", item.id, f"{body.change_qty:+d} {body.reason}")
    db.commit()
    db.refresh(item)
    return item


@router.get("/{item_id}/movements")
def movements(item_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    _own(db, user, item_id)
    rows = db.query(StockMovement).filter(StockMovement.inventory_id == item_id).order_by(
        StockMovement.created_at.desc()).all()
    return [{"id": r.id, "change_qty": r.change_qty, "reason": r.reason,
             "ref_type": r.ref_type, "ref_id": r.ref_id, "created_at": str(r.created_at)} for r in rows]


@router.get("/alerts/summary")
def alerts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(InventoryItem)
    if user.role != Role.super_admin:
        q = q.filter(InventoryItem.organization_id == user.organization_id)
    rows = q.all()
    soon = date.today() + timedelta(days=30)
    return {
        "low_stock": [{"id": r.id, "product_id": r.product_id, "quantity": r.quantity,
                       "reorder_level": r.reorder_level} for r in rows if r.quantity <= r.reorder_level],
        "expiring_soon": [{"id": r.id, "product_id": r.product_id, "expiry_date": str(r.expiry_date)}
                          for r in rows if r.expiry_date and r.expiry_date <= soon],
        "expired": [{"id": r.id, "product_id": r.product_id, "expiry_date": str(r.expiry_date)}
                    for r in rows if r.expiry_date and r.expiry_date < date.today()],
    }

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import (
    Delivery, InventoryItem, OrderItem, OrderStatus, Organization, PurchaseOrder,
    Role, StockMovement, SupplierOffer, SupplierRating, User,
)
from ..schemas import OrderIn, OrderOut, OrderStatusIn, OrgContactOut, RatingIn
from ..services import notify

router = APIRouter(prefix="/orders", tags=["orders"])


def _visible(db: Session, user: User, order_id: int) -> PurchaseOrder:
    order = db.get(PurchaseOrder, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if user.role == Role.super_admin:
        return order
    if user.organization_id not in (order.buyer_org_id, order.supplier_org_id):
        raise HTTPException(403, "Order belongs to other organizations")
    return order


def _counterparty(db: Session, order: PurchaseOrder, user: User) -> Organization | None:
    """The other side of the order from the caller's perspective:
    buyer sees the supplier, supplier sees the buyer."""
    other_id = order.supplier_org_id if user.organization_id == order.buyer_org_id else order.buyer_org_id
    return db.get(Organization, other_id)


def _order_out(db: Session, order: PurchaseOrder, user: User) -> OrderOut:
    out = OrderOut.model_validate(order)
    other = _counterparty(db, order, user)
    out.counterparty = OrgContactOut.model_validate(other) if other else None
    rating = db.query(SupplierRating).filter(SupplierRating.order_id == order.id).first()
    out.rated = rating is not None
    out.my_rating = rating.rating if rating is not None else None
    return out


@router.get("", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(PurchaseOrder)
    if user.role != Role.super_admin:
        q = q.filter((PurchaseOrder.buyer_org_id == user.organization_id)
                     | (PurchaseOrder.supplier_org_id == user.organization_id))
    orders = q.order_by(PurchaseOrder.created_at.desc()).limit(200).all()
    return [_order_out(db, o, user) for o in orders]


@router.post("", response_model=OrderOut, status_code=201)
def create_order(body: OrderIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.organization_id is None or user.role in (Role.super_admin,):
        raise HTTPException(403, "Only buyer organizations create orders")
    if body.supplier_org_id == user.organization_id:
        raise HTTPException(400, "You cannot order from your own organization")
    total = 0.0
    order = PurchaseOrder(buyer_org_id=user.organization_id, supplier_org_id=body.supplier_org_id,
                          notes=body.notes)
    db.add(order)
    db.flush()
    for item in body.items:
        offer = db.query(SupplierOffer).filter(
            SupplierOffer.supplier_org_id == body.supplier_org_id,
            SupplierOffer.product_id == item.product_id,
            SupplierOffer.is_active.is_(True)).first()
        if not offer:
            raise HTTPException(400, f"No active offer for product {item.product_id} from this supplier")
        if offer.quantity_available < item.quantity:
            raise HTTPException(400, f"Insufficient supplier stock for product {item.product_id}")
        db.add(OrderItem(order_id=order.id, product_id=item.product_id,
                         quantity=item.quantity, unit_price=offer.price))
        total += offer.price * item.quantity
    order.total_amount = total
    notify(db, body.supplier_org_id, "new_order", "New purchase order", f"Order #{order.id} total {total:.2f}")
    audit(db, user, "create_order", "purchase_order", order.id)
    db.commit()
    db.refresh(order)
    return _order_out(db, order, user)


@router.get("/{order_id}")
def get_order(order_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    order = _visible(db, user, order_id)
    items = db.query(OrderItem).filter(OrderItem.order_id == order.id).all()
    delivery = db.query(Delivery).filter(Delivery.order_id == order.id).first()
    other = _counterparty(db, order, user)
    return {"id": order.id, "buyer_org_id": order.buyer_org_id, "supplier_org_id": order.supplier_org_id,
            "status": order.status.value, "total_amount": order.total_amount, "notes": order.notes,
            "counterparty": (OrgContactOut.model_validate(other).model_dump(mode="json") if other else None),
            "items": [{"product_id": i.product_id, "quantity": i.quantity, "unit_price": i.unit_price} for i in items],
            "delivery": ({"status": delivery.status, "tracking_note": delivery.tracking_note} if delivery else None)}


@router.post("/{order_id}/status", response_model=OrderOut)
def set_status(order_id: int, body: OrderStatusIn, db: Session = Depends(get_db),
               user: User = Depends(current_user)):
    order = _visible(db, user, order_id)
    is_supplier = user.organization_id == order.supplier_org_id
    is_buyer = user.organization_id == order.buyer_org_id
    # Supplier accepts/rejects/ships/delivers; buyer confirms receipt; either cancels pending.
    allowed = {
        (OrderStatus.pending, OrderStatus.accepted): is_supplier,
        (OrderStatus.pending, OrderStatus.rejected): is_supplier,
        (OrderStatus.pending, OrderStatus.cancelled): is_supplier or is_buyer,
        (OrderStatus.accepted, OrderStatus.shipped): is_supplier,
        (OrderStatus.shipped, OrderStatus.delivered): is_supplier,
        (OrderStatus.delivered, OrderStatus.confirmed): is_buyer,
    }
    if not allowed.get((order.status, body.status), False):
        raise HTTPException(400, f"Cannot move order from {order.status.value} to {body.status.value} as this party")
    order.status = body.status
    if body.status in (OrderStatus.accepted, OrderStatus.shipped, OrderStatus.delivered):
        delivery = db.query(Delivery).filter(Delivery.order_id == order.id).first()
        if not delivery:
            delivery = Delivery(order_id=order.id)
            db.add(delivery)
        delivery.status = body.status.value
        delivery.tracking_note = body.tracking_note
    if body.status == OrderStatus.confirmed:
        # Automatic inventory update on confirmed receipt (Workflow A step 10).
        for item in db.query(OrderItem).filter(OrderItem.order_id == order.id).all():
            batch = f"ORD-{order.id}-{item.product_id}"
            inv = db.query(InventoryItem).filter(
                InventoryItem.organization_id == order.buyer_org_id,
                InventoryItem.product_id == item.product_id,
                InventoryItem.batch_number == batch).first()
            if not inv:
                inv = InventoryItem(organization_id=order.buyer_org_id, product_id=item.product_id,
                                    batch_number=batch, quantity=0, unit_cost=item.unit_price)
                db.add(inv)
                db.flush()
            inv.quantity += item.quantity
            db.add(StockMovement(inventory_id=inv.id, change_qty=item.quantity, reason="receipt",
                                 ref_type="purchase_order", ref_id=order.id, created_by_user_id=user.id))
            offer = db.query(SupplierOffer).filter(
                SupplierOffer.supplier_org_id == order.supplier_org_id,
                SupplierOffer.product_id == item.product_id).first()
            if offer:
                offer.quantity_available = max(0, offer.quantity_available - item.quantity)
    other = order.buyer_org_id if is_supplier else order.supplier_org_id
    notify(db, other, "order_update", f"Order #{order.id} {body.status.value}", body.tracking_note or "")
    audit(db, user, f"order_{body.status.value}", "purchase_order", order.id)
    db.commit()
    db.refresh(order)
    return _order_out(db, order, user)


@router.post("/{order_id}/rate")
def rate(order_id: int, body: RatingIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    order = _visible(db, user, order_id)
    if user.organization_id != order.buyer_org_id:
        raise HTTPException(403, "Only the buyer rates the supplier")
    if order.status != OrderStatus.confirmed:
        raise HTTPException(400, "Rate after confirming receipt")
    if db.query(SupplierRating).filter(SupplierRating.order_id == order.id).first():
        raise HTTPException(400, "This order has already been rated")
    db.add(SupplierRating(supplier_org_id=order.supplier_org_id, buyer_org_id=order.buyer_org_id,
                          order_id=order.id, rating=body.value, comment=body.comment))
    notify(db, order.supplier_org_id, "rating", "New rating received",
           f"Order #{order.id} was rated {body.value:g}/5 stars.")
    audit(db, user, "rate_supplier", "purchase_order", order.id)
    db.commit()
    return {"ok": True}

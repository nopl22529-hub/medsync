"""CSV report exports: inventory, orders, expiring batches.

Scoped to the caller's organization; Super Admin exports across all orgs.
"""
import csv
import io
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import authenticated_user
from ..models import InventoryItem, OrderItem, Organization, Product, PurchaseOrder, Role, User

router = APIRouter(prefix="/reports", tags=["reports"])


def _scope(user: User) -> int | None:
    """Organization id to filter by, or None for Super Admin (all orgs)."""
    if user.role == Role.super_admin:
        return None
    if user.organization_id is None:
        raise HTTPException(400, "You do not belong to an organization")
    return user.organization_id


def _csv_response(filename: str, header: list[str], rows: list[list]) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(rows)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _org_names(db: Session) -> dict[int, str]:
    return {o.id: o.name for o in db.query(Organization).all()}


@router.get("/inventory.csv")
def inventory_csv(db: Session = Depends(get_db), user: User = Depends(authenticated_user)):
    org_id = _scope(user)
    q = db.query(InventoryItem, Product).join(Product, InventoryItem.product_id == Product.id)
    if org_id is not None:
        q = q.filter(InventoryItem.organization_id == org_id)
    names = _org_names(db)
    rows = [[
        product.name, item.batch_number, item.quantity,
        item.expiry_date.isoformat() if item.expiry_date else "",
        item.reorder_level, names.get(item.organization_id, item.organization_id),
    ] for item, product in q.order_by(Product.name, InventoryItem.batch_number).all()]
    return _csv_response("inventory.csv",
                         ["product", "batch_number", "quantity", "expiry_date", "reorder_level", "organization"],
                         rows)


@router.get("/orders.csv")
def orders_csv(db: Session = Depends(get_db), user: User = Depends(authenticated_user)):
    org_id = _scope(user)
    q = db.query(PurchaseOrder, OrderItem, Product).join(
        OrderItem, OrderItem.order_id == PurchaseOrder.id).join(
        Product, OrderItem.product_id == Product.id)
    if org_id is not None:
        q = q.filter((PurchaseOrder.buyer_org_id == org_id)
                     | (PurchaseOrder.supplier_org_id == org_id))
    names = _org_names(db)
    rows = [[
        order.id, product.name, item.quantity, item.unit_price,
        round(item.quantity * item.unit_price, 2), order.status.value,
        names.get(order.buyer_org_id, order.buyer_org_id),
        names.get(order.supplier_org_id, order.supplier_org_id),
        order.created_at.isoformat(),
    ] for order, item, product in q.order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.id).all()]
    return _csv_response("orders.csv",
                         ["id", "product", "quantity", "unit_price", "total", "status",
                          "buyer", "supplier", "created_at"],
                         rows)


@router.get("/expiry.csv")
def expiry_csv(db: Session = Depends(get_db), user: User = Depends(authenticated_user)):
    org_id = _scope(user)
    today = date.today()
    horizon = today + timedelta(days=90)
    q = db.query(InventoryItem, Product).join(Product, InventoryItem.product_id == Product.id).filter(
        InventoryItem.expiry_date.isnot(None), InventoryItem.expiry_date <= horizon)
    if org_id is not None:
        q = q.filter(InventoryItem.organization_id == org_id)
    names = _org_names(db)
    rows = [[
        product.name, item.batch_number, item.quantity,
        item.expiry_date.isoformat(), (item.expiry_date - today).days,
        names.get(item.organization_id, item.organization_id),
    ] for item, product in q.order_by(InventoryItem.expiry_date).all()]
    return _csv_response("expiry.csv",
                         ["product", "batch_number", "quantity", "expiry_date", "days_left", "organization"],
                         rows)

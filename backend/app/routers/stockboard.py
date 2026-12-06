"""Stock board: simple need/surplus posts («ناقصني» / «عندي زيادة»).

Any approved organization posts an item it needs or has extra of
(item name + quantity, everything else optional). The board is NOT
limited to medicines: blood units («دم A+»), syringes, consumables and
equipment are all postable (see StockPostCategory). The board is
cross-org: everyone sees open posts and contacts the poster through
in-site chat.

Posts are cross-checked against real inventory: a «ناقصني» post also
lists other organizations holding surplus of the same item (stock
above their reorder level), and a «عندي زيادة» post lists organizations
running low on it. Matching is by normalized item name against catalog
products, so non-catalog items simply have no matches. Matching is
informational only — no automatic stock movement; humans coordinate,
then use the normal order/transfer flows. For blood, compatibility is
a specialist medical decision; the board never allocates anything.
"""
import re
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import (
    InventoryItem, Organization, Product, Role, StockPost, StockPostKind,
    StockPostStatus, User,
)
from ..schemas import StockMatchOut, StockPostIn, StockPostOut

router = APIRouter(prefix="/stock-board", tags=["stock-board"])

MAX_MATCHES = 10


def _norm(name: str | None) -> str:
    """Normalize an item/product name for matching: casefold + collapse
    whitespace, so "paracetamol  500mg" matches "Paracetamol 500mg"."""
    return re.sub(r"\s+", " ", (name or "").strip().casefold())


def _name_matches(item_norm: str, product: Product) -> bool:
    """A typed item name matches a catalog product when it equals the
    product (or generic) name, or is its leading words — so typing
    "Paracetamol" still finds "Paracetamol 500mg". Non-catalog items
    (blood, syringes, equipment…) match nothing and post normally."""
    if not item_norm:
        return False
    for candidate in (product.name, product.generic_name):
        cand = _norm(candidate)
        if cand and (cand == item_norm or cand.startswith(item_norm + " ")):
            return True
    return False


def _product_ids_for_post(post: StockPost, products: list[Product]) -> set[int]:
    ids: set[int] = set()
    if post.product_id is not None:
        ids.add(post.product_id)
    item = _norm(post.item_name)
    for p in products:
        if _name_matches(item, p):
            ids.add(p.id)
    return ids


def _matches_for_posts(db: Session, posts: list[StockPost]) -> dict[int, list[StockMatchOut]]:
    """Cross-check posts against other orgs' inventory, in one query.

    Need posts  -> orgs with surplus (per batch: quantity - reorder_level,
                   summed over non-expired batches of the matched product).
    Surplus posts -> orgs running low (total stock below total reorder
                   level); shortage = reorder total - stock total.
    The poster's own organization is never listed as its own match.
    """
    if not posts:
        return {}
    products = db.query(Product).all()
    product_by_id = {p.id: p for p in products}
    post_products = {post.id: _product_ids_for_post(post, products) for post in posts}
    wanted = set().union(*post_products.values()) if post_products else set()
    if not wanted:
        return {post.id: [] for post in posts}

    today = date.today()
    rows = db.query(InventoryItem, Organization).join(
        Organization, InventoryItem.organization_id == Organization.id).filter(
        InventoryItem.product_id.in_(wanted),
        Organization.status == "approved").all()

    # Aggregate usable (non-expired) stock per (org, product).
    agg: dict[tuple[int, int], dict] = {}
    for item, org in rows:
        if item.expiry_date is not None and item.expiry_date < today:
            continue  # expired stock is not usable surplus
        key = (item.organization_id, item.product_id)
        a = agg.setdefault(key, {
            "org": org, "product": product_by_id.get(item.product_id),
            "total": 0, "surplus": 0, "reorder_total": 0,
            "nearest_expiry": None, "batches": 0,
        })
        a["total"] += item.quantity
        a["surplus"] += max(0, item.quantity - item.reorder_level)
        a["reorder_total"] += item.reorder_level
        a["batches"] += 1
        if item.expiry_date is not None and (
                a["nearest_expiry"] is None or item.expiry_date < a["nearest_expiry"]):
            a["nearest_expiry"] = item.expiry_date

    result: dict[int, list[StockMatchOut]] = {}
    for post in posts:
        matches: list[StockMatchOut] = []
        for pid in post_products[post.id]:
            for (org_id, prod_id), a in agg.items():
                if prod_id != pid or org_id == post.organization_id:
                    continue
                org = a["org"]
                if post.kind == StockPostKind.need:
                    if a["surplus"] <= 0:
                        continue
                    matches.append(StockMatchOut(
                        organization_id=org.id, org_name=org.name,
                        org_type=org.type, org_city=org.city,
                        product_name=a["product"].name if a["product"] else post.item_name,
                        surplus_quantity=a["surplus"],
                        total_quantity=a["total"],
                        nearest_expiry=a["nearest_expiry"],
                        batch_count=a["batches"]))
                else:  # surplus post -> who is running low on it
                    shortage = a["reorder_total"] - a["total"]
                    if shortage <= 0:
                        continue
                    matches.append(StockMatchOut(
                        organization_id=org.id, org_name=org.name,
                        org_type=org.type, org_city=org.city,
                        product_name=a["product"].name if a["product"] else post.item_name,
                        shortage_quantity=shortage,
                        total_quantity=a["total"],
                        nearest_expiry=a["nearest_expiry"],
                        batch_count=a["batches"]))
        matches.sort(key=lambda m: -(m.surplus_quantity or m.shortage_quantity or 0))
        result[post.id] = matches[:MAX_MATCHES]
    return result


def _out(post: StockPost, org: Organization, user: User,
         matches: list[StockMatchOut] | None = None) -> StockPostOut:
    return StockPostOut(
        id=post.id,
        organization_id=post.organization_id,
        org_name=org.name,
        org_type=org.type,
        org_city=org.city,
        kind=post.kind,
        item_name=post.item_name,
        category=post.category,
        product_id=post.product_id,
        quantity=post.quantity,
        urgency=post.urgency,
        notes=post.notes,
        status=post.status,
        is_mine=post.organization_id == user.organization_id,
        is_demo=post.is_demo,
        created_at=post.created_at,
        matches=matches or [],
    )


@router.post("", response_model=StockPostOut, status_code=201)
def create_post(body: StockPostIn, db: Session = Depends(get_db),
                user: User = Depends(current_user)):
    if user.role == Role.super_admin or user.organization_id is None:
        raise HTTPException(403, "Only organization users post to the stock board")
    if body.product_id is not None and not db.get(Product, body.product_id):
        raise HTTPException(404, "Product not found")
    post = StockPost(
        organization_id=user.organization_id,
        created_by_user_id=user.id,
        kind=body.kind,
        item_name=body.item_name.strip(),
        category=body.category,
        product_id=body.product_id,
        quantity=body.quantity,
        urgency=body.urgency if body.kind == StockPostKind.need else "normal",
        notes=body.notes,
    )
    db.add(post)
    db.flush()
    audit(db, user, "create_stock_post", "stock_post", post.id,
          f"{body.kind.value} [{body.category.value}] {body.item_name} x{body.quantity}")
    db.commit()
    db.refresh(post)
    matches = _matches_for_posts(db, [post]).get(post.id, [])
    return _out(post, user.organization, user, matches)


@router.get("", response_model=list[StockPostOut])
def list_posts(kind: StockPostKind | None = None, q: str | None = None,
               db: Session = Depends(get_db), user: User = Depends(current_user)):
    """All open posts across approved organizations, newest first, each
    cross-checked against other organizations' inventory."""
    query = db.query(StockPost, Organization).join(
        Organization, StockPost.organization_id == Organization.id).filter(
        StockPost.status == StockPostStatus.open,
        Organization.status == "approved")
    if kind is not None:
        query = query.filter(StockPost.kind == kind)
    if q:
        query = query.filter(StockPost.item_name.ilike(f"%{q.strip()}%"))
    rows = query.order_by(StockPost.created_at.desc()).limit(200).all()
    matches = _matches_for_posts(db, [p for p, _ in rows])
    return [_out(p, o, user, matches.get(p.id, [])) for p, o in rows]


@router.get("/mine", response_model=list[StockPostOut])
def my_posts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.organization_id is None:
        return []
    rows = db.query(StockPost).filter(
        StockPost.organization_id == user.organization_id).order_by(
        StockPost.created_at.desc()).limit(200).all()
    matches = _matches_for_posts(db, rows)
    return [_out(p, user.organization, user, matches.get(p.id, [])) for p in rows]


@router.post("/{post_id}/close", response_model=StockPostOut)
def close_post(post_id: int, db: Session = Depends(get_db),
               user: User = Depends(current_user)):
    post = db.get(StockPost, post_id)
    if not post:
        raise HTTPException(404, "Post not found")
    if user.role != Role.super_admin and post.organization_id != user.organization_id:
        raise HTTPException(403, "Post belongs to another organization")
    post.status = StockPostStatus.closed
    audit(db, user, "close_stock_post", "stock_post", post.id)
    db.commit()
    db.refresh(post)
    org = db.get(Organization, post.organization_id)
    return _out(post, org, user)

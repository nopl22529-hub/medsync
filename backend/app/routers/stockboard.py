"""Stock board: simple need/surplus posts («ناقصني» / «عندي زيادة»).

Any approved organization posts a medicine it needs or has extra of
(name + quantity, everything else optional). The board is cross-org:
everyone sees open posts and contacts the poster through in-site chat.
No automatic matching or stock movement — humans coordinate, then use
the normal order/transfer flows.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import Organization, Product, Role, StockPost, StockPostKind, StockPostStatus, User
from ..schemas import StockPostIn, StockPostOut

router = APIRouter(prefix="/stock-board", tags=["stock-board"])


def _out(post: StockPost, org: Organization, user: User) -> StockPostOut:
    return StockPostOut(
        id=post.id,
        organization_id=post.organization_id,
        org_name=org.name,
        org_type=org.type,
        org_city=org.city,
        kind=post.kind,
        medicine_name=post.medicine_name,
        product_id=post.product_id,
        quantity=post.quantity,
        urgency=post.urgency,
        notes=post.notes,
        status=post.status,
        is_mine=post.organization_id == user.organization_id,
        is_demo=post.is_demo,
        created_at=post.created_at,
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
        medicine_name=body.medicine_name.strip(),
        product_id=body.product_id,
        quantity=body.quantity,
        urgency=body.urgency if body.kind == StockPostKind.need else "normal",
        notes=body.notes,
    )
    db.add(post)
    db.flush()
    audit(db, user, "create_stock_post", "stock_post", post.id,
          f"{body.kind.value} {body.medicine_name} x{body.quantity}")
    db.commit()
    db.refresh(post)
    return _out(post, user.organization, user)


@router.get("", response_model=list[StockPostOut])
def list_posts(kind: StockPostKind | None = None, q: str | None = None,
               db: Session = Depends(get_db), user: User = Depends(current_user)):
    """All open posts across approved organizations, newest first."""
    query = db.query(StockPost, Organization).join(
        Organization, StockPost.organization_id == Organization.id).filter(
        StockPost.status == StockPostStatus.open,
        Organization.status == "approved")
    if kind is not None:
        query = query.filter(StockPost.kind == kind)
    if q:
        query = query.filter(StockPost.medicine_name.ilike(f"%{q.strip()}%"))
    rows = query.order_by(StockPost.created_at.desc()).limit(200).all()
    return [_out(p, o, user) for p, o in rows]


@router.get("/mine", response_model=list[StockPostOut])
def my_posts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.organization_id is None:
        return []
    rows = db.query(StockPost).filter(
        StockPost.organization_id == user.organization_id).order_by(
        StockPost.created_at.desc()).limit(200).all()
    return [_out(p, user.organization, user) for p in rows]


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

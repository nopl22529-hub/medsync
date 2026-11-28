from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user, require_roles
from ..models import Organization, Product, Role, SupplierOffer, User
from ..schemas import OfferIn, OfferOut, ProductIn, ProductOut
from ..services import match_score

router = APIRouter(tags=["catalog"])


@router.get("/products", response_model=list[ProductOut])
def list_products(q: str = "", db: Session = Depends(get_db), _: User = Depends(current_user)):
    query = db.query(Product)
    if q:
        like = f"%{q}%"
        query = query.filter(Product.name.ilike(like) | Product.generic_name.ilike(like))
    return query.order_by(Product.name).limit(200).all()


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(body: ProductIn, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(Role.pharma_manager, Role.supplier_manager, Role.super_admin))):
    p = Product(**body.model_dump(), manufacturer_org_id=user.organization_id)
    db.add(p)
    audit(db, user, "create_product", "product", None, body.name)
    db.commit()
    db.refresh(p)
    return p


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, body: ProductIn, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(Role.pharma_manager, Role.supplier_manager, Role.super_admin))):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    if user.role != Role.super_admin and p.manufacturer_org_id not in (None, user.organization_id):
        raise HTTPException(403, "You can only edit your own products")
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    audit(db, user, "update_product", "product", p.id)
    db.commit()
    db.refresh(p)
    return p


@router.get("/offers/mine", response_model=list[OfferOut])
def my_offers(db: Session = Depends(get_db),
              user: User = Depends(require_roles(Role.pharma_manager, Role.supplier_manager))):
    return db.query(SupplierOffer).filter(SupplierOffer.supplier_org_id == user.organization_id).all()


@router.post("/offers", response_model=OfferOut, status_code=201)
def upsert_offer(body: OfferIn, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.pharma_manager, Role.supplier_manager))):
    if not db.get(Product, body.product_id):
        raise HTTPException(404, "Product not found")
    offer = db.query(SupplierOffer).filter(
        SupplierOffer.supplier_org_id == user.organization_id,
        SupplierOffer.product_id == body.product_id).first()
    if offer:
        offer.price, offer.quantity_available, offer.delivery_days = body.price, body.quantity_available, body.delivery_days
        offer.is_active = True
    else:
        offer = SupplierOffer(supplier_org_id=user.organization_id, **body.model_dump())
        db.add(offer)
    audit(db, user, "upsert_offer", "supplier_offer", None, f"product={body.product_id}")
    db.commit()
    db.refresh(offer)
    return offer


@router.get("/marketplace/search")
def marketplace_search(q: str = "", product_id: int | None = None, needed_qty: int = 1,
                       db: Session = Depends(get_db), _: User = Depends(current_user)):
    """Cross-org by design: buyers compare all active supplier offers."""
    query = db.query(SupplierOffer, Product, Organization).join(
        Product, SupplierOffer.product_id == Product.id).join(
        Organization, SupplierOffer.supplier_org_id == Organization.id).filter(
        SupplierOffer.is_active.is_(True), Organization.status == "approved")
    if product_id:
        query = query.filter(SupplierOffer.product_id == product_id)
    if q:
        query = query.filter(Product.name.ilike(f"%{q}%") | Product.generic_name.ilike(f"%{q}%"))
    results = []
    for offer, product, org in query.limit(200).all():
        scored = match_score(db, offer, needed_qty)
        scored.update({"product_name": product.name, "supplier_name": org.name,
                       "supplier_city": org.city, "is_demo": offer.is_demo})
        results.append(scored)
    results.sort(key=lambda r: r["score"], reverse=True)
    return {"results": results, "recommended_offer_id": results[0]["offer_id"] if results else None,
            "note": "Recommendation = highest transparent score (price/availability/delivery/reliability). Human confirms the order."}

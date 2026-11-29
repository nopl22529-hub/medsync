from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, require_roles
from ..models import Organization, OrgStatus, Product, Role, User
from ..schemas import OrgOut, OrgUpdate, ProductOut
from ..services import notify

router = APIRouter(tags=["organizations"])


@router.get("/admin/organizations", response_model=list[OrgOut])
def list_orgs(status: OrgStatus | None = None, db: Session = Depends(get_db),
              _: User = Depends(require_roles(Role.super_admin))):
    q = db.query(Organization)
    if status:
        q = q.filter(Organization.status == status)
    return q.order_by(Organization.created_at.desc()).all()


@router.post("/admin/organizations/{org_id}/approve", response_model=OrgOut)
def approve(org_id: int, db: Session = Depends(get_db), admin: User = Depends(require_roles(Role.super_admin))):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found")
    org.status = OrgStatus.approved
    notify(db, org.id, "org_approved", "Organization approved", "Your MedSync organization is now active.")
    audit(db, admin, "approve_org", "organization", org.id)
    db.commit()
    db.refresh(org)
    return org


@router.post("/admin/organizations/{org_id}/reject", response_model=OrgOut)
def reject(org_id: int, db: Session = Depends(get_db), admin: User = Depends(require_roles(Role.super_admin))):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found")
    org.status = OrgStatus.rejected
    audit(db, admin, "reject_org", "organization", org.id)
    db.commit()
    db.refresh(org)
    return org


@router.get("/admin/products", response_model=list[ProductOut])
def list_products_by_status(status: str = "pending", db: Session = Depends(get_db),
                            _: User = Depends(require_roles(Role.super_admin))):
    return db.query(Product).filter(Product.status == status).order_by(Product.created_at.desc()).all()


@router.post("/admin/products/{product_id}/approve", response_model=ProductOut)
def approve_product(product_id: int, db: Session = Depends(get_db),
                    admin: User = Depends(require_roles(Role.super_admin))):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    p.status = "approved"
    if p.manufacturer_org_id:
        notify(db, p.manufacturer_org_id, "product_approved", "Product approved",
               f"'{p.name}' is now in the shared MedSync catalog.", user_id=p.created_by_user_id)
    audit(db, admin, "approve_product", "product", p.id)
    db.commit()
    db.refresh(p)
    return p


@router.post("/admin/products/{product_id}/reject", response_model=ProductOut)
def reject_product(product_id: int, db: Session = Depends(get_db),
                   admin: User = Depends(require_roles(Role.super_admin))):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    p.status = "rejected"
    if p.manufacturer_org_id:
        notify(db, p.manufacturer_org_id, "product_rejected", "Product suggestion rejected",
               f"'{p.name}' was not added to the shared MedSync catalog.", user_id=p.created_by_user_id)
    audit(db, admin, "reject_product", "product", p.id)
    db.commit()
    db.refresh(p)
    return p


@router.get("/organizations/me", response_model=OrgOut)
def my_org(db: Session = Depends(get_db), user: User = Depends(require_roles(
        Role.hospital_admin, Role.pharmacy_manager, Role.pharma_manager,
        Role.supplier_manager, Role.bloodbank_admin))):
    return user.organization


@router.patch("/organizations/me", response_model=OrgOut)
def update_my_org(body: OrgUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles(
        Role.hospital_admin, Role.pharmacy_manager, Role.pharma_manager,
        Role.supplier_manager, Role.bloodbank_admin))):
    org = user.organization
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(org, k, v)
    audit(db, user, "update_org_profile", "organization", org.id)
    db.commit()
    db.refresh(org)
    return org

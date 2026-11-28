from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import Organization, OrgStatus, OrgType, Role, User
from ..schemas import Login, PasswordChange, RefreshIn, RegisterOrg, TokenOut, UserOut
from ..security import access_token, decode_token, hash_password, refresh_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])

ROLE_BY_ORG = {
    OrgType.hospital: Role.hospital_admin,
    OrgType.pharmacy: Role.pharmacy_manager,
    OrgType.pharma_company: Role.pharma_manager,
    OrgType.supplier: Role.supplier_manager,
    OrgType.blood_bank: Role.bloodbank_admin,
}


@router.post("/register", response_model=UserOut, status_code=201)
def register(body: RegisterOrg, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(400, "Email already registered")
    if body.license_no and db.query(Organization).filter(Organization.license_no == body.license_no).first():
        raise HTTPException(400, "License number already registered")
    org = Organization(name=body.organization_name, type=body.organization_type,
                       status=OrgStatus.pending, license_no=body.license_no,
                       email=body.email, city=body.city, phone=body.phone)
    db.add(org)
    db.flush()
    user = User(email=body.email, hashed_password=hash_password(body.password),
                full_name=body.full_name, role=ROLE_BY_ORG[body.organization_type],
                organization_id=org.id)
    db.add(user)
    audit(db, user, "register", "organization", org.id, "Org registered, awaiting Super Admin approval")
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenOut)
def login(body: Login, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(401, "Invalid email or password")
    if user.role != Role.super_admin and user.organization and user.organization.status != OrgStatus.approved:
        raise HTTPException(403, f"Organization status is '{user.organization.status.value}'. Awaiting Super Admin approval.")
    audit(db, user, "login", "user", user.id)
    db.commit()
    return TokenOut(access_token=access_token(user.id), refresh_token=refresh_token(user.id))


@router.post("/refresh", response_model=TokenOut)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    uid = decode_token(body.refresh_token, "refresh")
    if uid is None or not db.get(User, uid):
        raise HTTPException(401, "Invalid refresh token")
    return TokenOut(access_token=access_token(uid), refresh_token=refresh_token(uid))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.post("/change-password")
def change_password(body: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.hashed_password):
        raise HTTPException(400, "Current password is incorrect")
    user.hashed_password = hash_password(body.new_password)
    audit(db, user, "change_password", "user", user.id)
    db.commit()
    return {"ok": True}

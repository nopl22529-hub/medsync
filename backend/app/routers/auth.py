import json
import secrets
import urllib.error
import urllib.parse
import urllib.request

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import audit, authenticated_user, current_user
from ..models import Invite, Organization, OrgStatus, OrgType, Role, User
from ..schemas import CompleteOrg, GoogleIn, GoogleOut, Login, PasswordChange, RefreshIn, RegisterOrg, TokenOut, UserOut
from ..security import access_token, decode_token, hash_password, refresh_token, verify_password
from ..services import ROLE_BY_ORG_TYPE, attach_pending_invite, role_for_org_type

router = APIRouter(prefix="/auth", tags=["auth"])

ROLE_BY_ORG = ROLE_BY_ORG_TYPE


@router.post("/register", response_model=UserOut, status_code=201)
def register(body: RegisterOrg, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(400, "Email already registered")
    # Team invite? Join the inviting organization as a member instead of
    # creating a new organization.
    invite = db.query(Invite).filter(
        Invite.email == body.email.lower(), Invite.status == "pending").order_by(Invite.created_at).first()
    if invite is not None:
        org = db.get(Organization, invite.org_id)
        if org is not None:
            user = User(email=body.email, hashed_password=hash_password(body.password),
                        full_name=body.full_name, role=role_for_org_type(org.type),
                        organization_id=None)
            db.add(user)
            db.flush()
            attach_pending_invite(db, user)  # attaches to org, marks invite accepted + notifies
            audit(db, user, "register_invite_join", "organization", org.id,
                  "Joined organization via team invite")
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
                raise HTTPException(400, "Email already registered")
            db.refresh(user)
            return user
    if body.license_no and db.query(Organization).filter(Organization.license_no == body.license_no).first():
        raise HTTPException(400, "License number already registered")
    org = Organization(name=body.organization_name, type=body.organization_type,
                       status=OrgStatus.pending, license_no=body.license_no,
                       email=body.email, city=body.city, phone=body.phone)
    db.add(org)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "License number already registered")
    user = User(email=body.email, hashed_password=hash_password(body.password),
                full_name=body.full_name, role=ROLE_BY_ORG[body.organization_type],
                organization_id=org.id)
    db.add(user)
    audit(db, user, "register", "organization", org.id, "Org registered, awaiting Super Admin approval")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "Email or license number already registered")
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


def _verify_google_id_token(id_token: str) -> dict:
    """Verify a Google ID token via Google's tokeninfo endpoint (no new deps)."""
    if not settings.google_client_id:
        raise HTTPException(503, "Google sign-in is not configured")
    url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(id_token)
    try:
        with urllib.request.urlopen(url, timeout=5) as resp:
            if resp.status != 200:
                raise HTTPException(401, "Invalid Google token")
            info = json.loads(resp.read().decode("utf-8"))
    except HTTPException:
        raise
    except (urllib.error.URLError, ValueError, TimeoutError):
        raise HTTPException(401, "Invalid Google token")
    if info.get("aud") != settings.google_client_id:
        raise HTTPException(401, "Invalid Google token")
    if info.get("email_verified") not in ("true", True):
        raise HTTPException(401, "Google email is not verified")
    if not info.get("email") or not info.get("sub"):
        raise HTTPException(401, "Invalid Google token")
    return info


@router.post("/google", response_model=GoogleOut)
def google_login(body: GoogleIn, db: Session = Depends(get_db)):
    info = _verify_google_id_token(body.id_token)
    sub, email = info["sub"], info["email"].lower()
    name = info.get("name") or email.split("@")[0]

    user = db.query(User).filter(User.google_sub == sub).first()
    if user is None:
        user = db.query(User).filter(User.email == email).first()
        if user is not None:
            user.google_sub = sub  # link Google identity to the existing account
    if user is None:
        has_super_admin = db.query(User).filter(User.role == Role.super_admin).first() is not None
        user = User(
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            full_name=name,
            # First-ever account bootstraps the platform as Super Admin;
            # everyone else completes organization onboarding next.
            role=Role.hospital_admin if has_super_admin else Role.super_admin,
            organization_id=None,
            is_demo=False,
            google_sub=sub,
        )
        db.add(user)
        db.flush()
    if not user.is_active:
        raise HTTPException(401, "User not found or inactive")
    # Team invite? An org-less account with a pending invite joins that
    # organization as a member instead of going through org onboarding.
    attach_pending_invite(db, user)
    if user.role != Role.super_admin and user.organization and user.organization.status != OrgStatus.approved:
        raise HTTPException(403, f"Organization status is '{user.organization.status.value}'. Awaiting Super Admin approval.")
    needs_org = user.role != Role.super_admin and user.organization_id is None
    audit(db, user, "google_login", "user", user.id)
    db.commit()
    return GoogleOut(access_token=access_token(user.id), refresh_token=refresh_token(user.id),
                     needs_org=needs_org)


@router.post("/complete-registration", response_model=UserOut)
def complete_registration(body: CompleteOrg, user: User = Depends(authenticated_user), db: Session = Depends(get_db)):
    if user.role == Role.super_admin or user.organization_id is not None:
        raise HTTPException(400, "This account already has an organization")
    if body.license_no and db.query(Organization).filter(Organization.license_no == body.license_no).first():
        raise HTTPException(400, "License number already registered")
    org = Organization(name=body.organization_name, type=body.organization_type,
                       status=OrgStatus.pending, license_no=body.license_no,
                       email=user.email, city=body.city, phone=body.phone)
    db.add(org)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "License number already registered")
    user.organization_id = org.id
    user.role = ROLE_BY_ORG[body.organization_type]
    user.org_role = "owner"
    audit(db, user, "complete_registration", "organization", org.id,
          "Org attached after Google sign-in, awaiting Super Admin approval")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "License number already registered")
    db.refresh(user)
    return user


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(authenticated_user)):
    return user


@router.post("/change-password")
def change_password(body: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.hashed_password):
        raise HTTPException(400, "Current password is incorrect")
    user.hashed_password = hash_password(body.new_password)
    audit(db, user, "change_password", "user", user.id)
    db.commit()
    return {"ok": True}

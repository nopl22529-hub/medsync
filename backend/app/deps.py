from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import OrgStatus, Role, User
from .security import decode_token

oauth2 = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def authenticated_user(token: str = Depends(oauth2), db: Session = Depends(get_db)) -> User:
    """Token-valid, active user — no organization-approval gate.

    Used by /auth/me and /auth/complete-registration so a Google sign-in
    user who has not attached an organization yet can still identify
    themselves and finish onboarding.
    """
    uid = decode_token(token, "access")
    if uid is None:
        raise HTTPException(401, "Invalid or expired token")
    user = db.get(User, uid)
    if not user or not user.is_active:
        raise HTTPException(401, "User not found or inactive")
    return user


def current_user(user: User = Depends(authenticated_user)) -> User:
    if user.role != Role.super_admin:
        org = user.organization
        if org is None or org.status != OrgStatus.approved:
            raise HTTPException(403, "Organization is not approved yet")
    return user


def require_roles(*roles: Role):
    def _dep(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "Insufficient permissions for this action")
        return user
    return _dep


def audit(db: Session, user: User | None, action: str, entity: str = "", entity_id=None, detail: str = ""):
    from .models import AuditLog
    db.add(AuditLog(user_id=user.id if user else None,
                    organization_id=user.organization_id if user else None,
                    action=action, entity=entity, entity_id=entity_id, detail=detail[:500]))

"""Organization team management: members + email invites.

The organization creator is the "owner" (User.org_role). Owners invite
teammates by email; invited people join as "member" with the standard role
for the org type (see services.role_for_org_type). Members have the same
workspace access as the owner — org_role only gates team management.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import Invite, Organization, User
from ..schemas import InviteIn, InviteOut, MemberOut
from ..services import notify, role_for_org_type

router = APIRouter(prefix="/org", tags=["org"])


def _require_org(user: User) -> int:
    if user.organization_id is None:
        raise HTTPException(400, "You do not belong to an organization")
    return user.organization_id


def _require_owner(user: User) -> int:
    org_id = _require_org(user)
    if user.org_role != "owner":
        raise HTTPException(403, "Only the organization owner can manage the team")
    return org_id


def _member_out(u: User) -> MemberOut:
    return MemberOut(id=u.id, name=u.full_name, email=u.email, role=u.role,
                     org_role=u.org_role, is_active=u.is_active, created_at=u.created_at)


@router.get("/members", response_model=list[MemberOut])
def list_members(db: Session = Depends(get_db), user: User = Depends(current_user)):
    org_id = _require_org(user)
    members = db.query(User).filter(User.organization_id == org_id).order_by(User.created_at).all()
    return [_member_out(m) for m in members]


@router.post("/invites", response_model=InviteOut)
def create_invite(body: InviteIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    org_id = _require_owner(user)
    email = body.email.lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing is not None:
        if existing.organization_id is not None:
            raise HTTPException(400, "User already belongs to an organization")
        # Org-less account: attach immediately as a member.
        org = db.get(Organization, org_id)
        existing.organization_id = org_id
        existing.role = role_for_org_type(org.type)
        existing.org_role = "member"
        invite = Invite(org_id=org_id, email=email, invited_by=user.id, status="accepted")
        db.add(invite)
        notify(db, org_id, "team", "New team member added",
               f"{existing.full_name} ({existing.email}) was added to your organization.")
        audit(db, user, "invite_attach_user", "user", existing.id, email)
        db.commit()
        db.refresh(invite)
        return invite
    pending = db.query(Invite).filter(
        Invite.org_id == org_id, Invite.email == email, Invite.status == "pending").first()
    if pending is not None:
        return pending
    invite = Invite(org_id=org_id, email=email, invited_by=user.id, status="pending")
    db.add(invite)
    audit(db, user, "invite_create", "invite", None, email)
    db.commit()
    db.refresh(invite)
    return invite


@router.get("/invites", response_model=list[InviteOut])
def list_invites(db: Session = Depends(get_db), user: User = Depends(current_user)):
    org_id = _require_owner(user)
    return db.query(Invite).filter(
        Invite.org_id == org_id, Invite.status == "pending").order_by(Invite.created_at.desc()).all()


@router.delete("/invites/{invite_id}")
def revoke_invite(invite_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    org_id = _require_owner(user)
    invite = db.get(Invite, invite_id)
    if invite is None or invite.org_id != org_id:
        raise HTTPException(404, "Invite not found")
    if invite.status != "pending":
        raise HTTPException(400, "Only pending invites can be revoked")
    invite.status = "revoked"
    audit(db, user, "invite_revoke", "invite", invite.id, invite.email)
    db.commit()
    return {"ok": True}


@router.delete("/members/{user_id}")
def remove_member(user_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    org_id = _require_owner(user)
    member = db.get(User, user_id)
    if member is None or member.organization_id != org_id:
        raise HTTPException(404, "Member not found")
    if member.id == user.id:
        raise HTTPException(400, "You cannot remove yourself")
    if member.org_role == "owner":
        raise HTTPException(400, "You cannot remove an organization owner")
    member.organization_id = None
    member.org_role = "member"
    notify(db, org_id, "team", "Team member removed",
           f"{member.full_name} ({member.email}) was removed from your organization.")
    audit(db, user, "member_remove", "user", member.id, member.email)
    db.commit()
    return {"ok": True}

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user, require_roles
from ..models import BloodRequest, BloodRequestStatus, BloodUnit, OrgType, Organization, Role, User
from ..schemas import BloodRequestIn, BloodRequestOut, BloodReviewIn, BloodUnitIn, BloodUnitOut
from ..services import BLOOD_COMPATIBILITY, notify

router = APIRouter(prefix="/blood", tags=["blood"])


@router.get("/compatibility")
def compatibility(_: User = Depends(current_user)):
    return {"compatibility_donor_to_recipients": BLOOD_COMPATIBILITY,
            "note": "Informational only. MedSync never auto-allocates blood; a blood bank admin reviews every request."}


@router.get("/units", response_model=list[BloodUnitOut])
def my_units(db: Session = Depends(get_db), user: User = Depends(require_roles(Role.bloodbank_admin))):
    return db.query(BloodUnit).filter(BloodUnit.bloodbank_org_id == user.organization_id).all()


@router.post("/units", response_model=BloodUnitOut, status_code=201)
def add_unit(body: BloodUnitIn, db: Session = Depends(get_db),
             user: User = Depends(require_roles(Role.bloodbank_admin))):
    unit = BloodUnit(bloodbank_org_id=user.organization_id, **body.model_dump())
    db.add(unit)
    if body.units <= 2:
        notify(db, user.organization_id, "blood_shortage", "Blood shortage warning",
               f"{body.blood_group} has only {body.units} units.")
    audit(db, user, "add_blood_unit", "blood_unit", None, body.blood_group)
    db.commit()
    db.refresh(unit)
    return unit


@router.patch("/units/{unit_id}", response_model=BloodUnitOut)
def update_unit(unit_id: int, body: BloodUnitIn, db: Session = Depends(get_db),
                user: User = Depends(require_roles(Role.bloodbank_admin))):
    unit = db.get(BloodUnit, unit_id)
    if not unit or unit.bloodbank_org_id != user.organization_id:
        raise HTTPException(404, "Blood unit not found for your blood bank")
    for k, v in body.model_dump().items():
        setattr(unit, k, v)
    audit(db, user, "update_blood_unit", "blood_unit", unit.id)
    db.commit()
    db.refresh(unit)
    return unit


@router.get("/availability")
def availability(blood_group: str | None = None, db: Session = Depends(get_db),
                 _: User = Depends(current_user)):
    """Cross-org availability search for hospitals (Workflow C step 2-3)."""
    q = db.query(BloodUnit, Organization).join(
        Organization, BloodUnit.bloodbank_org_id == Organization.id).filter(
        Organization.status == "approved")
    if blood_group:
        q = q.filter(BloodUnit.blood_group == blood_group)
    return [{"bloodbank_org_id": org.id, "bloodbank_name": org.name, "blood_group": u.blood_group,
             "units": u.units, "expiry_date": str(u.expiry_date) if u.expiry_date else None,
             "is_demo": u.is_demo} for u, org in q.limit(200).all()]


@router.post("/requests", response_model=BloodRequestOut, status_code=201)
def create_request(body: BloodRequestIn, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(Role.hospital_admin))):
    req = BloodRequest(hospital_org_id=user.organization_id, **body.model_dump())
    db.add(req)
    db.flush()
    targets = [body.bloodbank_org_id] if body.bloodbank_org_id else [
        o.id for o in db.query(Organization).filter(
            Organization.type == OrgType.blood_bank, Organization.status == "approved").all()]
    for t in targets:
        notify(db, t, "blood_request", f"Blood request: {body.blood_group} x{body.units_needed}",
               f"Urgency: {body.urgency}. Requires manual review — no automatic allocation.")
    audit(db, user, "create_blood_request", "blood_request", req.id)
    db.commit()
    db.refresh(req)
    return req


@router.get("/requests", response_model=list[BloodRequestOut])
def list_requests(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(BloodRequest)
    if user.role == Role.hospital_admin:
        q = q.filter(BloodRequest.hospital_org_id == user.organization_id)
    elif user.role == Role.bloodbank_admin:
        q = q.filter((BloodRequest.bloodbank_org_id == user.organization_id)
                     | (BloodRequest.bloodbank_org_id.is_(None)))
    elif user.role != Role.super_admin:
        raise HTTPException(403, "Blood requests are visible to hospitals and blood banks only")
    return q.order_by(BloodRequest.created_at.desc()).limit(200).all()


@router.post("/requests/{request_id}/review", response_model=BloodRequestOut)
def review(request_id: int, body: BloodReviewIn, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.bloodbank_admin))):
    req = db.get(BloodRequest, request_id)
    if not req:
        raise HTTPException(404, "Blood request not found")
    if req.status != BloodRequestStatus.pending:
        raise HTTPException(400, "Request already reviewed")
    if req.bloodbank_org_id and req.bloodbank_org_id != user.organization_id:
        raise HTTPException(403, "Request addressed to another blood bank")
    if body.accept:
        available = db.query(func.coalesce(func.sum(BloodUnit.units), 0)).filter(
            BloodUnit.bloodbank_org_id == user.organization_id,
            BloodUnit.blood_group == req.blood_group).scalar() or 0
        if available < req.units_needed:
            raise HTTPException(400, f"Insufficient {req.blood_group} units ({available} available). "
                                     "Reject or ask the hospital to adjust — do not over-commit.")
        req.status = BloodRequestStatus.accepted
        req.bloodbank_org_id = user.organization_id
    else:
        req.status = BloodRequestStatus.rejected
    req.reviewed_by_user_id = user.id
    notify(db, req.hospital_org_id, "blood_review", f"Blood request #{req.id} {req.status.value}", body.note or "")
    audit(db, user, f"blood_{req.status.value}", "blood_request", req.id)
    db.commit()
    db.refresh(req)
    return req

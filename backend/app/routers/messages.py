"""Org-to-org messaging. One conversation per organization pair; both
organizations must be approved. Super Admin has no organization and
therefore cannot participate (400)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, current_user
from ..models import Conversation, Message, Organization, OrgStatus, PurchaseOrder, User, now
from ..schemas import (
    ConversationIn, ConversationOut, LastMessageOut, MessageIn, MessageOut,
    OrgContactOut,
)
from ..services import notify

router = APIRouter(prefix="/messages", tags=["messages"])


def _my_org_id(user: User) -> int:
    if user.organization_id is None:
        raise HTTPException(400, "Super Admin has no organization")
    return user.organization_id


def _other_org_id(conv: Conversation, my_org_id: int) -> int:
    return conv.org_b_id if conv.org_a_id == my_org_id else conv.org_a_id


def _conversation_out(db: Session, conv: Conversation, my_org_id: int) -> ConversationOut:
    other = db.get(Organization, _other_org_id(conv, my_org_id))
    last = db.query(Message).filter(Message.conversation_id == conv.id).order_by(
        Message.created_at.desc(), Message.id.desc()).first()
    unread = db.query(func.count(Message.id)).filter(
        Message.conversation_id == conv.id,
        Message.sender_org_id != my_org_id,
        Message.read_at.is_(None)).scalar() or 0
    return ConversationOut(
        id=conv.id,
        other_org=OrgContactOut.model_validate(other),
        order_id=conv.order_id,
        last_message=(LastMessageOut(body=last.body, created_at=last.created_at,
                                     sender_org_id=last.sender_org_id) if last else None),
        unread_count=int(unread),
        updated_at=conv.updated_at,
    )


def _participant_conversation(db: Session, conversation_id: int, my_org_id: int) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    if my_org_id not in (conv.org_a_id, conv.org_b_id):
        raise HTTPException(403, "Not a participant in this conversation")
    return conv


def _message_out(db: Session, msg: Message) -> MessageOut:
    out = MessageOut.model_validate(msg)
    sender = db.get(User, msg.sender_user_id)
    out.sender_name = sender.full_name if sender else None
    return out


@router.post("/conversations", response_model=ConversationOut)
def start_conversation(body: ConversationIn, db: Session = Depends(get_db),
                       user: User = Depends(current_user)):
    my_org_id = _my_org_id(user)
    if body.org_id == my_org_id:
        raise HTTPException(400, "You cannot message your own organization")
    target = db.get(Organization, body.org_id)
    if not target:
        raise HTTPException(404, "Organization not found")
    if target.status != OrgStatus.approved:
        raise HTTPException(400, "Organization is not approved")
    if body.order_id is not None and not db.get(PurchaseOrder, body.order_id):
        raise HTTPException(404, "Order not found")
    a, b = sorted((my_org_id, body.org_id))
    conv = db.query(Conversation).filter(
        Conversation.org_a_id == a, Conversation.org_b_id == b).first()
    if not conv:
        conv = Conversation(org_a_id=a, org_b_id=b, order_id=body.order_id)
        db.add(conv)
        audit(db, user, "start_conversation", "conversation", None, f"with org {body.org_id}")
        db.commit()
        db.refresh(conv)
    elif body.order_id is not None and conv.order_id is None:
        conv.order_id = body.order_id
        db.commit()
        db.refresh(conv)
    return _conversation_out(db, conv, my_org_id)


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(db: Session = Depends(get_db), user: User = Depends(current_user)):
    my_org_id = _my_org_id(user)
    convs = db.query(Conversation).filter(or_(
        Conversation.org_a_id == my_org_id,
        Conversation.org_b_id == my_org_id)).order_by(
        Conversation.updated_at.desc(), Conversation.id.desc()).limit(200).all()
    return [_conversation_out(db, c, my_org_id) for c in convs]


@router.get("/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(current_user)):
    my_org_id = _my_org_id(user)
    count = db.query(func.count(Message.id)).join(
        Conversation, Message.conversation_id == Conversation.id).filter(
        or_(Conversation.org_a_id == my_org_id, Conversation.org_b_id == my_org_id),
        Message.sender_org_id != my_org_id,
        Message.read_at.is_(None)).scalar() or 0
    return {"count": int(count)}


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
def list_messages(conversation_id: int, limit: int = 100, db: Session = Depends(get_db),
                  user: User = Depends(current_user)):
    my_org_id = _my_org_id(user)
    conv = _participant_conversation(db, conversation_id, my_org_id)
    # Opening the thread marks the other org's messages as read.
    db.query(Message).filter(
        Message.conversation_id == conv.id,
        Message.sender_org_id != my_org_id,
        Message.read_at.is_(None)).update({Message.read_at: now()}, synchronize_session=False)
    db.commit()
    rows = db.query(Message).filter(Message.conversation_id == conv.id).order_by(
        Message.created_at.desc(), Message.id.desc()).limit(max(1, min(limit, 500))).all()
    return [_message_out(db, m) for m in reversed(rows)]


@router.post("/conversations/{conversation_id}/messages", response_model=MessageOut, status_code=201)
def send_message(conversation_id: int, body: MessageIn, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    my_org_id = _my_org_id(user)
    conv = _participant_conversation(db, conversation_id, my_org_id)
    text = body.body.strip()
    if not text:
        raise HTTPException(400, "Message body is empty")
    msg = Message(conversation_id=conv.id, sender_org_id=my_org_id,
                  sender_user_id=user.id, body=text)
    db.add(msg)
    conv.updated_at = now()
    other_org_id = _other_org_id(conv, my_org_id)
    notify(db, other_org_id, "message", "New message", text[:120])
    audit(db, user, "send_message", "conversation", conv.id)
    db.commit()
    db.refresh(msg)
    return _message_out(db, msg)

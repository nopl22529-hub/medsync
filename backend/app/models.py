"""MedSync database models. Normalized, org-isolated, demo-flagged.

Organization is the isolation boundary: every business row carries
organization_id (or buyer/supplier org ids) and API queries filter by the
caller's organization unless the caller is Super Admin or the endpoint is
explicitly cross-org (marketplace search, blood availability search).
"""
import enum
from datetime import datetime

from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, Enum, Float,
    ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


def now():
    return datetime.utcnow()


class Role(str, enum.Enum):
    super_admin = "super_admin"
    hospital_admin = "hospital_admin"
    pharmacy_manager = "pharmacy_manager"
    pharma_manager = "pharma_manager"
    supplier_manager = "supplier_manager"
    bloodbank_admin = "bloodbank_admin"


class OrgType(str, enum.Enum):
    hospital = "hospital"
    pharmacy = "pharmacy"
    pharma_company = "pharma_company"
    supplier = "supplier"
    blood_bank = "blood_bank"


class OrgStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    suspended = "suspended"


class OrderStatus(str, enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    shipped = "shipped"
    delivered = "delivered"
    confirmed = "confirmed"
    cancelled = "cancelled"


class BloodRequestStatus(str, enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    fulfilled = "fulfilled"
    cancelled = "cancelled"


class TransferStatus(str, enum.Enum):
    suggested = "suggested"
    approved = "approved"
    rejected = "rejected"
    completed = "completed"


class StockPostKind(str, enum.Enum):
    need = "need"        # «ناقصني» — the org is missing this item
    surplus = "surplus"  # «عندي زيادة» — the org has extra of this item


class StockPostCategory(str, enum.Enum):
    """What kind of item a stock-board post is about. The board is NOT
    limited to medicines: blood units, syringes, consumables and
    equipment are all postable items."""
    medicine = "medicine"    # دواء
    blood = "blood"          # دم (e.g. «دم A+», quantity in units)
    supplies = "supplies"    # مستلزمات (syringes, gloves, consumables…)
    equipment = "equipment"  # أجهزة
    other = "other"          # أخرى


class StockPostStatus(str, enum.Enum):
    open = "open"
    closed = "closed"


class Organization(Base):
    __tablename__ = "organizations"
    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False, index=True)
    type = Column(Enum(OrgType), nullable=False, index=True)
    status = Column(Enum(OrgStatus), default=OrgStatus.pending, nullable=False, index=True)
    license_no = Column(String(100), unique=True, nullable=True)
    email = Column(String(200), nullable=True)
    phone = Column(String(50), nullable=True)
    city = Column(String(100), nullable=True)
    address = Column(String(300), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    users = relationship("User", back_populates="organization")


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String(200), unique=True, nullable=False, index=True)
    hashed_password = Column(String(300), nullable=False)
    full_name = Column(String(200), nullable=False)
    role = Column(Enum(Role), nullable=False, index=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=True, index=True)
    # Position inside the organization: "owner" (creator / first user) or
    # "member" (joined via invite). Owners manage the team.
    org_role = Column(String(20), default="owner", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    google_sub = Column(String(100), unique=True, nullable=True, index=True)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    organization = relationship("Organization", back_populates="users")


class Product(Base):
    __tablename__ = "products"
    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False, index=True)
    generic_name = Column(String(200), nullable=True, index=True)
    category = Column(String(100), nullable=True, index=True)
    unit = Column(String(50), default="unit", nullable=False)
    manufacturer_org_id = Column(ForeignKey("organizations.id"), nullable=True, index=True)
    description = Column(Text, nullable=True)
    status = Column(String(20), default="approved", nullable=False, index=True)  # pending|approved|rejected
    created_by_user_id = Column(ForeignKey("users.id"), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class SupplierOffer(Base):
    """A supplier/pharma company's sellable offer for a product (marketplace)."""
    __tablename__ = "supplier_offers"
    id = Column(Integer, primary_key=True)
    supplier_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    price = Column(Float, nullable=False)
    quantity_available = Column(Integer, default=0, nullable=False)
    delivery_days = Column(Integer, default=3, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    __table_args__ = (
        UniqueConstraint("supplier_org_id", "product_id", name="uq_offer_supplier_product"),
        CheckConstraint("price >= 0", name="ck_offer_price"),
        CheckConstraint("quantity_available >= 0", name="ck_offer_qty"),
    )


class InventoryItem(Base):
    __tablename__ = "inventory"
    id = Column(Integer, primary_key=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    batch_number = Column(String(100), nullable=False, index=True)
    quantity = Column(Integer, default=0, nullable=False)
    manufacturing_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True, index=True)
    reorder_level = Column(Integer, default=10, nullable=False)
    unit_cost = Column(Float, default=0, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    __table_args__ = (
        UniqueConstraint("organization_id", "product_id", "batch_number", name="uq_inv_org_prod_batch"),
        CheckConstraint("quantity >= 0", name="ck_inv_qty"),
    )


class StockMovement(Base):
    __tablename__ = "stock_movements"
    id = Column(Integer, primary_key=True)
    inventory_id = Column(ForeignKey("inventory.id"), nullable=False, index=True)
    change_qty = Column(Integer, nullable=False)
    reason = Column(String(100), nullable=False)  # receipt|issue|adjustment|transfer_in|transfer_out
    ref_type = Column(String(50), nullable=True)
    ref_id = Column(Integer, nullable=True)
    created_by_user_id = Column(ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)


class ConsumptionRecord(Base):
    """Daily usage per org/product — input to demand forecasting."""
    __tablename__ = "consumption_records"
    id = Column(Integer, primary_key=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    quantity_used = Column(Integer, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"
    id = Column(Integer, primary_key=True)
    buyer_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    supplier_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    status = Column(Enum(OrderStatus), default=OrderStatus.pending, nullable=False, index=True)
    total_amount = Column(Float, default=0, nullable=False)
    notes = Column(Text, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    id = Column(Integer, primary_key=True)
    order_id = Column(ForeignKey("purchase_orders.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Float, nullable=False)
    order = relationship("PurchaseOrder", back_populates="items")
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_item_qty"),)


class Delivery(Base):
    __tablename__ = "deliveries"
    id = Column(Integer, primary_key=True)
    order_id = Column(ForeignKey("purchase_orders.id"), unique=True, nullable=False)
    status = Column(String(50), default="preparing", nullable=False)
    tracking_note = Column(String(300), nullable=True)
    eta_days = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class SupplierRating(Base):
    __tablename__ = "supplier_ratings"
    id = Column(Integer, primary_key=True)
    supplier_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    buyer_org_id = Column(ForeignKey("organizations.id"), nullable=False)
    order_id = Column(ForeignKey("purchase_orders.id"), nullable=True)
    rating = Column(Float, nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_rating"),
        # One rating per order. NULL order_id (demo seed ratings) never collides.
        # Existing production tables predate this constraint; the rate endpoint
        # also enforces it in code.
        UniqueConstraint("order_id", name="uq_rating_order"),
    )


class BloodUnit(Base):
    __tablename__ = "blood_units"
    id = Column(Integer, primary_key=True)
    bloodbank_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    blood_group = Column(String(5), nullable=False, index=True)  # A+ A- B+ B- AB+ AB- O+ O-
    units = Column(Integer, default=0, nullable=False)
    expiry_date = Column(Date, nullable=True, index=True)
    batch_code = Column(String(100), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    __table_args__ = (CheckConstraint("units >= 0", name="ck_blood_units"),)


class BloodRequest(Base):
    """Hospital -> blood bank request. NEVER auto-allocated: a blood bank
    admin must review and accept/reject. Compatibility is informational only."""
    __tablename__ = "blood_requests"
    id = Column(Integer, primary_key=True)
    hospital_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    bloodbank_org_id = Column(ForeignKey("organizations.id"), nullable=True, index=True)
    blood_group = Column(String(5), nullable=False, index=True)
    units_needed = Column(Integer, nullable=False)
    urgency = Column(String(20), default="normal", nullable=False)  # normal|urgent|emergency
    status = Column(Enum(BloodRequestStatus), default=BloodRequestStatus.pending, nullable=False, index=True)
    notes = Column(Text, nullable=True)
    reviewed_by_user_id = Column(ForeignKey("users.id"), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    user_id = Column(ForeignKey("users.id"), nullable=True, index=True)
    type = Column(String(50), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)


class Prediction(Base):
    """Baseline forecast output. is_simulated=True whenever demo/synthetic
    history was used. Not clinically validated; human approval required."""
    __tablename__ = "predictions"
    id = Column(Integer, primary_key=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    horizon_days = Column(Integer, default=30, nullable=False)
    predicted_demand = Column(Float, nullable=False)
    current_stock = Column(Integer, nullable=False)
    shortage_risk = Column(String(20), nullable=False)  # low|medium|high
    recommended_order_qty = Column(Integer, default=0, nullable=False)
    model_label = Column(String(100), default="baseline-moving-average-v1", nullable=False)
    is_simulated = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)


class StockTransfer(Base):
    """Smart redistribution suggestion. Requires approval from both orgs
    (recorded as status transitions) before inventory changes."""
    __tablename__ = "stock_transfers"
    id = Column(Integer, primary_key=True)
    from_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    to_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    batch_number = Column(String(100), nullable=True)
    status = Column(Enum(TransferStatus), default=TransferStatus.suggested, nullable=False, index=True)
    reason = Column(Text, nullable=True)
    is_simulated = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class Conversation(Base):
    """Org-to-org chat thread. One conversation per org pair: org_a_id is
    always the smaller id (normalized in the router) so a pair dedupes.
    order_id is optional context (the order that started the chat)."""
    __tablename__ = "conversations"
    id = Column(Integer, primary_key=True)
    org_a_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    org_b_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    order_id = Column(ForeignKey("purchase_orders.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")
    __table_args__ = (
        UniqueConstraint("org_a_id", "org_b_id", name="uq_conversation_pair"),
        CheckConstraint("org_a_id < org_b_id", name="ck_conversation_pair_order"),
    )


class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True)
    conversation_id = Column(ForeignKey("conversations.id"), nullable=False, index=True)
    sender_org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    sender_user_id = Column(ForeignKey("users.id"), nullable=False, index=True)
    body = Column(Text, nullable=False)
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)
    conversation = relationship("Conversation", back_populates="messages")


class Invite(Base):
    """Organization team invite by email. When the invited person registers
    (email/password) or signs in with Google, a pending invite auto-attaches
    them to the organization as a member instead of creating a new org."""
    __tablename__ = "invites"
    id = Column(Integer, primary_key=True)
    org_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    email = Column(String(200), nullable=False, index=True)  # stored lowercased
    invited_by = Column(ForeignKey("users.id"), nullable=False)
    status = Column(String(20), default="pending", nullable=False, index=True)  # pending|accepted|revoked
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class StockPost(Base):
    """Simple need/surplus board post («ناقصني» / «عندي زيادة»).

    Any approved organization can post an item it needs or has extra of —
    not just medicines: blood units, syringes, consumables, equipment,
    anything (see StockPostCategory). The board is cross-org (like
    marketplace search): everyone sees open posts and contacts the poster
    through in-site chat. Posts carry a free-text item name («اسم الصنف»,
    what the user typed) plus an optional catalog product link. No
    automatic matching or stock movement happens here — humans coordinate,
    then use the normal order/transfer flows. For blood posts the board is
    coordination only: blood compatibility is a specialist medical
    decision, never an automatic allocation.
    """
    __tablename__ = "stock_posts"
    id = Column(Integer, primary_key=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=False, index=True)
    created_by_user_id = Column(ForeignKey("users.id"), nullable=True)
    kind = Column(Enum(StockPostKind), nullable=False, index=True)
    # Free-text item name («اسم الصنف»). The DB column keeps its original
    # name "medicine_name" (pre-generalization) so no rename migration is
    # needed on the live database.
    item_name = Column("medicine_name", String(200), nullable=False, index=True)
    category = Column(Enum(StockPostCategory), default=StockPostCategory.medicine,
                      nullable=False, index=True)
    product_id = Column(ForeignKey("products.id"), nullable=True, index=True)
    quantity = Column(Integer, nullable=False)
    urgency = Column(String(20), default="normal", nullable=False)  # normal|urgent|emergency (need posts)
    notes = Column(Text, nullable=True)
    status = Column(Enum(StockPostStatus), default=StockPostStatus.open, nullable=False, index=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_stock_post_qty"),)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    user_id = Column(ForeignKey("users.id"), nullable=True, index=True)
    organization_id = Column(ForeignKey("organizations.id"), nullable=True, index=True)
    action = Column(String(100), nullable=False, index=True)
    entity = Column(String(50), nullable=True)
    entity_id = Column(Integer, nullable=True)
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)

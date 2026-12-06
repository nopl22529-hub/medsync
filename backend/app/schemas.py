from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from .models import (
    BloodRequestStatus, OrderStatus, OrgStatus, OrgType, Role,
    StockPostCategory, StockPostKind, StockPostStatus, TransferStatus,
)


def _blank_to_none(v):
    # Optional text fields arrive as "" from HTML forms. Storing "" in the
    # unique license_no column makes every second blank-license registration
    # fail with an unhandled IntegrityError (HTTP 500); NULLs never collide.
    if isinstance(v, str):
        return v.strip() or None
    return v


class RegisterOrg(BaseModel):
    organization_name: str = Field(min_length=2, max_length=200)
    organization_type: OrgType
    license_no: Optional[str] = None
    city: Optional[str] = None
    phone: Optional[str] = None
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("license_no", "city", "phone", mode="before")
    @classmethod
    def _normalize_optional(cls, v):
        return _blank_to_none(v)


class Login(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshIn(BaseModel):
    refresh_token: str


class GoogleIn(BaseModel):
    id_token: str


class GoogleOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    needs_org: bool = False


class CompleteOrg(BaseModel):
    organization_name: str = Field(min_length=2, max_length=200)
    organization_type: OrgType
    license_no: Optional[str] = None
    city: Optional[str] = None
    phone: Optional[str] = None

    @field_validator("license_no", "city", "phone", mode="before")
    @classmethod
    def _normalize_optional(cls, v):
        return _blank_to_none(v)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: Role
    organization_id: Optional[int]
    org_role: str = "owner"
    is_demo: bool

    class Config:
        from_attributes = True


class MemberOut(BaseModel):
    id: int
    name: str
    email: str
    role: Role
    org_role: str
    is_active: bool
    created_at: datetime


class InviteIn(BaseModel):
    email: EmailStr


class InviteOut(BaseModel):
    id: int
    org_id: int
    email: str
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class OrgOut(BaseModel):
    id: int
    name: str
    type: OrgType
    status: OrgStatus
    license_no: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    city: Optional[str]
    address: Optional[str]
    is_demo: bool

    class Config:
        from_attributes = True


class OrgUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    address: Optional[str] = None


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    generic_name: Optional[str] = None
    category: Optional[str] = None
    unit: str = "unit"
    description: Optional[str] = None


class ProductOut(ProductIn):
    id: int
    manufacturer_org_id: Optional[int]
    status: str = "approved"
    created_by_user_id: Optional[int] = None
    is_demo: bool

    class Config:
        from_attributes = True


class OfferIn(BaseModel):
    product_id: int
    price: float = Field(ge=0)
    quantity_available: int = Field(ge=0)
    delivery_days: int = Field(ge=0, le=90)


class OfferOut(OfferIn):
    id: int
    supplier_org_id: int
    is_active: bool
    is_demo: bool

    class Config:
        from_attributes = True


class InventoryIn(BaseModel):
    product_id: int
    batch_number: str = Field(min_length=1, max_length=100)
    quantity: int = Field(ge=0)
    manufacturing_date: Optional[date] = None
    expiry_date: Optional[date] = None
    reorder_level: int = Field(default=10, ge=0)
    unit_cost: float = Field(default=0, ge=0)


class InventoryOut(InventoryIn):
    id: int
    organization_id: int
    is_demo: bool

    class Config:
        from_attributes = True


class InventoryAdjust(BaseModel):
    change_qty: int
    reason: str = "adjustment"


class OrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class OrderIn(BaseModel):
    supplier_org_id: int
    items: list[OrderItemIn] = Field(min_length=1)
    notes: Optional[str] = None


class OrgContactOut(BaseModel):
    """Counterparty contact card shown once two orgs are connected
    (order placed or conversation started)."""
    id: int
    name: str
    type: OrgType
    city: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None

    class Config:
        from_attributes = True


class OrderOut(BaseModel):
    id: int
    buyer_org_id: int
    supplier_org_id: int
    status: OrderStatus
    total_amount: float
    notes: Optional[str]
    is_demo: bool
    counterparty: Optional[OrgContactOut] = None
    rated: bool = False
    my_rating: Optional[float] = None

    class Config:
        from_attributes = True


class OrderStatusIn(BaseModel):
    status: OrderStatus
    tracking_note: Optional[str] = None


class RatingIn(BaseModel):
    # Accepts either `stars` (int 1-5, current frontend) or the legacy
    # `rating` float. `stars` wins when both are sent.
    stars: Optional[int] = Field(default=None, ge=1, le=5)
    rating: Optional[float] = Field(default=None, ge=1, le=5)
    comment: Optional[str] = None

    @model_validator(mode="after")
    def _require_value(self):
        if self.stars is None and self.rating is None:
            raise ValueError("stars is required (1-5)")
        return self

    @property
    def value(self) -> float:
        return float(self.stars if self.stars is not None else self.rating)


class BloodUnitIn(BaseModel):
    blood_group: str = Field(pattern=r"^(A|B|AB|O)[+-]$")
    units: int = Field(ge=0)
    expiry_date: Optional[date] = None
    batch_code: Optional[str] = None


class BloodUnitOut(BloodUnitIn):
    id: int
    bloodbank_org_id: int
    is_demo: bool

    class Config:
        from_attributes = True


class BloodRequestIn(BaseModel):
    blood_group: str = Field(pattern=r"^(A|B|AB|O)[+-]$")
    units_needed: int = Field(gt=0)
    urgency: str = "normal"
    bloodbank_org_id: Optional[int] = None
    notes: Optional[str] = None


class BloodRequestOut(BloodRequestIn):
    id: int
    hospital_org_id: int
    status: BloodRequestStatus
    is_demo: bool

    class Config:
        from_attributes = True


class BloodReviewIn(BaseModel):
    accept: bool
    note: Optional[str] = None


class NotificationOut(BaseModel):
    id: int
    type: str
    title: str
    body: Optional[str]
    is_read: bool

    class Config:
        from_attributes = True


class PredictionOut(BaseModel):
    id: int
    organization_id: int
    product_id: int
    horizon_days: int
    predicted_demand: float
    current_stock: int
    shortage_risk: str
    recommended_order_qty: int
    model_label: str
    is_simulated: bool

    class Config:
        from_attributes = True


class TransferOut(BaseModel):
    id: int
    from_org_id: int
    to_org_id: int
    product_id: int
    quantity: int
    status: TransferStatus
    reason: Optional[str]
    is_simulated: bool

    class Config:
        from_attributes = True


class TransferDecision(BaseModel):
    approve: bool


class ConversationIn(BaseModel):
    org_id: int
    order_id: Optional[int] = None


class LastMessageOut(BaseModel):
    body: str
    created_at: datetime
    sender_org_id: int


class ConversationOut(BaseModel):
    id: int
    other_org: OrgContactOut
    order_id: Optional[int] = None
    last_message: Optional[LastMessageOut] = None
    unread_count: int = 0
    updated_at: datetime


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class StockPostIn(BaseModel):
    kind: StockPostKind
    # Free-text item name («اسم الصنف») — any item, not just medicines:
    # blood («دم A+»), syringes, consumables, equipment…
    item_name: str = Field(min_length=2, max_length=200)
    category: StockPostCategory = StockPostCategory.medicine
    product_id: Optional[int] = None
    quantity: int = Field(gt=0)
    urgency: str = Field(default="normal", pattern=r"^(normal|urgent|emergency)$")
    notes: Optional[str] = None

    @field_validator("item_name", "notes", mode="before")
    @classmethod
    def _normalize_text(cls, v):
        return _blank_to_none(v) if isinstance(v, str) else v


class StockMatchOut(BaseModel):
    """One cross-org inventory match for a stock-board post.

    For a «ناقصني» (need) post: an organization holding surplus of the
    same item (stock above its reorder level); surplus_quantity is
    how much it could spare. For a «عندي زيادة» (surplus) post: an
    organization running low on the same item; shortage_quantity is
    how far below its reorder level it sits. Matches only happen when
    the typed item name matches a catalog product in inventory;
    non-catalog items (blood, supplies…) simply have no matches.
    Informational only — the humans still coordinate through chat and
    the normal order flows.
    """
    organization_id: int
    org_name: str
    org_type: OrgType
    org_city: Optional[str] = None
    product_name: str
    surplus_quantity: Optional[int] = None
    shortage_quantity: Optional[int] = None
    total_quantity: int = 0
    nearest_expiry: Optional[date] = None
    batch_count: int = 0


class StockPostOut(BaseModel):
    id: int
    organization_id: int
    org_name: str
    org_type: OrgType
    org_city: Optional[str] = None
    kind: StockPostKind
    item_name: str
    category: StockPostCategory = StockPostCategory.medicine
    product_id: Optional[int] = None
    quantity: int
    urgency: str
    notes: Optional[str] = None
    status: StockPostStatus
    is_mine: bool = False
    is_demo: bool
    created_at: datetime
    matches: list[StockMatchOut] = []


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    sender_org_id: int
    sender_user_id: int
    sender_name: Optional[str] = None
    body: str
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True

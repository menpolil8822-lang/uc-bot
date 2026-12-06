from pydantic import BaseModel, Field, EmailStr, field_validator
from typing import Optional, List
from datetime import datetime
from backend.models import OrderStatus, PaymentProvider


class ProductBase(BaseModel):
    uc_amount: int = Field(..., gt=0, description="UC amount")
    name: str = Field(..., max_length=100)
    description: Optional[str] = None
    price_uah: float = Field(..., gt=0, description="Sale price in UAH (client price)")
    cost_uah: Optional[float] = Field(None, ge=0, description="Cost via Midasbuy in UAH (wholesale)")
    profit_uah: Optional[float] = Field(None, description="Calculated profit per unit")
    is_custom: bool = False
    min_uc: Optional[int] = None
    max_uc: Optional[int] = None
    is_active: bool = True
    sort_order: int = 0
    # Midasbuy fields
    midasbuy_product_id: Optional[str] = Field(None, max_length=100, description="Midasbuy internal product ID")
    midasbuy_url: Optional[str] = Field(None, max_length=500, description="Direct link to Midasbuy product")


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    price_uah: Optional[float] = Field(None, gt=0)
    cost_uah: Optional[float] = Field(None, ge=0)
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None
    midasbuy_product_id: Optional[str] = Field(None, max_length=100)
    midasbuy_url: Optional[str] = Field(None, max_length=500)


class ProductResponse(ProductBase):
    id: int
    margin_percent: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PromoCodeBase(BaseModel):
    code: str = Field(..., max_length=50)
    discount_percent: Optional[float] = Field(None, ge=0, le=100)
    discount_fixed: Optional[float] = Field(None, ge=0)
    max_uses: int = 1
    expires_at: Optional[datetime] = None


class PromoCodeCreate(PromoCodeBase):
    pass


class PromoCodeResponse(PromoCodeBase):
    id: int
    used_count: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class OrderItemCreate(BaseModel):
    product_id: int
    quantity: Optional[int] = None  # For custom packages


class OrderCreate(BaseModel):
    product_id: int
    pubg_id: str = Field(..., pattern=r"^\d{5,12}$", description="PUBG ID: 5-12 digits")
    quantity: Optional[int] = None  # For custom packages
    tip: float = Field(0, ge=0, le=10000)
    promo_code: Optional[str] = Field(None, max_length=50)
    email: Optional[EmailStr] = None
    user_id: Optional[int] = None  # Telegram user ID
    items: Optional[List[OrderItemCreate]] = None  # Cart: multiple positions

    @field_validator('quantity')
    @classmethod
    def validate_quantity(cls, v, info):
        if v is not None and v <= 0:
            raise ValueError("Quantity must be positive")
        return v


class OrderResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    product_id: int
    pubg_id: str
    quantity: int
    tip: float
    promo_code: Optional[str]
    email: Optional[str]
    total_amount: float
    cost_amount: Optional[float] = None
    profit_amount: Optional[float] = None
    status: OrderStatus
    payment_provider: Optional[PaymentProvider]
    payment_url: Optional[str]
    admin_confirmed: bool
    midasbuy_status: Optional[str] = None
    midasbuy_order_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OrderStatusResponse(BaseModel):
    id: int
    status: OrderStatus
    payment_url: Optional[str] = None
    admin_confirmed: bool = False

    class Config:
        from_attributes = True


class PaymentCreate(BaseModel):
    provider: PaymentProvider


class PaymentResponse(BaseModel):
    payment_url: str
    payment_id: str


class WebhookResponse(BaseModel):
    success: bool
    message: Optional[str] = None


class AdminConfirmRequest(BaseModel):
    secret: str


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime
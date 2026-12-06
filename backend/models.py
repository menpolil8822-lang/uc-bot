from sqlalchemy import (
    Column, Integer, BigInteger, String, Float, Boolean, DateTime, Enum, ForeignKey, Text, Index, JSON
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from backend.database import Base
import enum
from datetime import datetime


class User(Base):
    __tablename__ = "users"

    id = Column(BigInteger, primary_key=True, index=True)  # Telegram user ID
    username = Column(String(100), nullable=True)
    first_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=True)
    language_code = Column(String(10), nullable=True)
    referrer_id = Column(BigInteger, nullable=True, index=True)  # Referrer user ID
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    orders = relationship("Order", back_populates="user", primaryjoin="User.id == Order.user_id", foreign_keys="Order.user_id")


class OrderStatus(str, enum.Enum):
    PENDING = "pending"
    PAID = "paid"
    DELIVERING = "delivering"
    DELIVERED = "delivered"
    FAILED = "failed"
    CANCELLED = "cancelled"


class PaymentProvider(str, enum.Enum):
    LIQPAY = "liqpay"
    NOWPAYMENTS = "nowpayments"
    WAYFORPAY = "wayforpay"
    FONDY = "fondy"
    MONOBANK = "monobank"
    CRYPTOCLOUD = "cryptocloud"


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    uc_amount = Column(Integer, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    price_uah = Column(Float, nullable=False)  # Sale price in UAH (client price)
    cost_uah = Column(Float, nullable=True)  # Cost via Midasbuy in UAH (wholesale)
    profit_uah = Column(Float, nullable=True)  # Calculated profit per unit = price_uah - cost_uah
    is_custom = Column(Boolean, default=False)  # Custom amount package
    min_uc = Column(Integer, nullable=True)  # For custom packages
    max_uc = Column(Integer, nullable=True)  # For custom packages
    is_active = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)
    # Midasbuy-specific fields
    midasbuy_product_id = Column(String(100), nullable=True)  # Midasbuy internal product ID
    midasbuy_url = Column(String(500), nullable=True)  # Direct link to Midasbuy product
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    orders = relationship("Order", back_populates="product")

    @property
    def margin_percent(self) -> float:
        """Calculate margin percentage."""
        if self.cost_uah and self.cost_uah > 0:
            return ((self.price_uah - self.cost_uah) / self.cost_uah) * 100
        return 0.0

    def calculate_profit(self) -> float:
        """Calculate profit per unit."""
        if self.cost_uah:
            return self.price_uah - self.cost_uah
        return 0.0

    def __repr__(self):
        return f"<Product(id={self.id}, uc={self.uc_amount}, price={self.price_uah}, cost={self.cost_uah}, profit={self.profit_uah})>"


class PromoCode(Base):
    __tablename__ = "promo_codes"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False, index=True)
    discount_percent = Column(Float, nullable=True)  # Percentage discount
    discount_fixed = Column(Float, nullable=True)  # Fixed amount discount
    max_uses = Column(Integer, default=1)
    used_count = Column(Integer, default=0)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    def is_valid(self) -> bool:
        if not self.is_active:
            return False
        if self.max_uses > 0 and self.used_count >= self.max_uses:
            return False
        if self.expires_at and self.expires_at < datetime.utcnow():
            return False
        return True

    def apply_discount(self, amount: float) -> float:
        if self.discount_percent:
            return amount * (1 - self.discount_percent / 100)
        if self.discount_fixed:
            return max(0, amount - self.discount_fixed)
        return amount


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(BigInteger, nullable=True, index=True)  # Telegram user ID (no FK constraint, relationship uses primaryjoin)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    pubg_id = Column(String(20), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)  # Actual UC amount for custom orders
    tip = Column(Float, default=0)
    promo_code = Column(String(50), nullable=True)
    email = Column(String(255), nullable=True)
    total_amount = Column(Float, nullable=False)  # Final amount in UAH (client paid)
    cost_amount = Column(Float, nullable=True)  # Total cost via Midasbuy in UAH
    profit_amount = Column(Float, nullable=True)  # Total profit for this order
    items_json = Column(JSON, nullable=True)  # Cart items snapshot (JSON)
    status = Column(Enum(OrderStatus), default=OrderStatus.PENDING, index=True)
    payment_provider = Column(Enum(PaymentProvider), nullable=True)
    payment_id = Column(String(100), nullable=True)  # External payment ID
    payment_url = Column(String(500), nullable=True)  # URL for redirect
    admin_confirmed = Column(Boolean, default=False)
    confirmed_at = Column(DateTime(timezone=True), nullable=True)
    # Midasbuy fulfillment fields
    midasbuy_status = Column(String(50), nullable=True)  # queued, processing, completed, failed
    midasbuy_order_id = Column(String(100), nullable=True)  # Midasbuy order reference
    midasbuy_notes = Column(Text, nullable=True)  # Admin notes for fulfillment
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    product = relationship("Product", back_populates="orders")
    user = relationship("User", back_populates="orders", foreign_keys=[user_id], primaryjoin="User.id == Order.user_id")

    def __repr__(self):
        return f"<Order(id={self.id}, pubg_id={self.pubg_id}, status={self.status}, profit={self.profit_amount})>"


class PaymentLog(Base):
    __tablename__ = "payment_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False, index=True)
    provider = Column(Enum(PaymentProvider), nullable=False)
    event_type = Column(String(50), nullable=False)  # created, callback, verified, failed
    payload = Column(Text, nullable=True)  # JSON payload
    response = Column(Text, nullable=True)  # Response from provider
    is_success = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("Order")


class AdminActionLog(Base):
    __tablename__ = "admin_action_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False, index=True)
    action = Column(String(50), nullable=False)  # confirm_delivery, cancel, refund
    admin_id = Column(String(100), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("Order")


# Indexes
Index("ix_orders_pubg_id_status", Order.pubg_id, Order.status)
Index("ix_orders_created_at_status", Order.created_at, Order.status)
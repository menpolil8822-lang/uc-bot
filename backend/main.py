import mimetypes

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/svg+xml", ".svg")

from fastapi import FastAPI, Request, Header, HTTPException, Depends, status
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from contextlib import asynccontextmanager
import logging
from backend.database import init_db, get_db
from backend.models import OrderStatus, PaymentProvider
from backend.schemas import (
    ProductResponse, OrderCreate, OrderResponse, OrderStatusResponse,
    PaymentCreate, PaymentResponse, WebhookResponse, AdminConfirmRequest, HealthResponse
)
from backend.services import OrderService, PaymentService
from backend.payments import PaymentProviderNotConfigured
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
from backend.config import settings

logging.basicConfig(level=logging.INFO if settings.DEBUG else logging.WARNING)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()

    # Auto-sync product catalog on startup
    from backend.services import OrderService
    from backend.database import async_session_maker
    async with async_session_maker() as session:
        service = OrderService(session)
        await service.sync_catalog()

    logger.info("Database initialized and catalog synced")
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="UC Bot API",
    description="Backend for PUBG Mobile UC Shop Telegram Mini App",
    version="1.0.0",
    lifespan=lifespan
)

# Mount static files for Mini App
app.mount("/static", StaticFiles(directory="miniapp"), name="static")


# Dependency for admin secret verification
async def verify_admin_secret(secret: str = Header(..., alias="X-Admin-Secret")):
    if secret != settings.ADMIN_WEBHOOK_SECRET:
        raise HTTPException(status_code=401, detail="Invalid admin secret")
    return True


# Root route - redirect to Mini App
@app.get("/")
async def root_redirect():
    return RedirectResponse(url="/app")

# Health check
@app.get("/health", response_model=HealthResponse)
async def health_check():
    return HealthResponse(status="ok", timestamp=__import__("datetime").datetime.utcnow())


# Users
@app.post("/api/users/upsert")
async def upsert_user(user_data: dict, db: AsyncSession = Depends(get_db)):
    """Create or update user (for referral tracking)."""
    from backend.models import User
    from sqlalchemy import select

    user_id = user_data.get("id")
    if not user_id:
        raise HTTPException(status_code=400, detail="User ID required")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if user:
        # Update existing user
        if user_data.get("username") is not None:
            user.username = user_data["username"]
        if user_data.get("first_name") is not None:
            user.first_name = user_data["first_name"]
        if user_data.get("last_name") is not None:
            user.last_name = user_data["last_name"]
        if user_data.get("language_code") is not None:
            user.language_code = user_data["language_code"]
        # Only set referrer if not already set
        if user_data.get("referrer_id") and not user.referrer_id:
            user.referrer_id = user_data["referrer_id"]
    else:
        # Create new user
        user = User(
            id=user_id,
            username=user_data.get("username"),
            first_name=user_data.get("first_name"),
            last_name=user_data.get("last_name"),
            language_code=user_data.get("language_code"),
            referrer_id=user_data.get("referrer_id"),
        )
        db.add(user)

    await db.commit()
    return {"status": "ok", "user_id": user_id}


@app.get("/api/users/{user_id}")
async def get_user(user_id: int, db: AsyncSession = Depends(get_db)):
    """Get user by ID."""
    from backend.models import User
    from sqlalchemy import select

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "id": user.id,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "language_code": user.language_code,
        "referrer_id": user.referrer_id,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


# Lookup PUBG player nickname by ID (from existing orders of this user)
@app.get("/api/users/lookup")
async def lookup_pubg_nickname(pubg_id: str, db: AsyncSession = Depends(get_db)):
    """Find a known nickname for a PUBG ID from orders."""
    from backend.models import Order, User
    from sqlalchemy import select, desc

    result = await db.execute(
        select(Order)
        .where(Order.pubg_id == pubg_id)
        .order_by(desc(Order.created_at))
        .limit(1)
    )
    order = result.scalar_one_or_none()

    nickname = None
    if order and order.user_id:
        user_result = await db.execute(select(User).where(User.id == order.user_id))
        user = user_result.scalar_one_or_none()
        if user:
            nickname = user.first_name or user.username

    return {"nickname": nickname or pubg_id}


# Catalog
@app.get("/api/catalog", response_model=List[ProductResponse])
async def get_catalog(db: AsyncSession = Depends(get_db)):
    """Get list of available UC packages."""
    service = OrderService(db)
    products = await service.get_products(active_only=True)
    return products


# Available payment methods
@app.get("/api/payment-methods/available")
async def get_available_payment_methods(db: AsyncSession = Depends(get_db)):
    """Get list of configured payment providers (Ukrainian + USDT only)."""
    service = PaymentService(db)
    providers = await service.get_available_providers()

    # Map provider enum to display info
    provider_info = {
        "liqpay": {"id": "liqpay", "name": "Карта Украины (Visa / Mastercard)", "icon": "💳", "recommended": True},
        "monobank": {"id": "monobank", "name": "Монобанк / Приват24", "icon": "🏦", "recommended": False},
        "nowpayments": {"id": "nowpayments", "name": "Криптовалюта (USDT)", "icon": "💎", "recommended": False},
        "cryptocloud": {"id": "cryptocloud", "name": "USDT — CryptoCloud", "icon": "💎", "recommended": False},
        "wayforpay": {"id": "wayforpay", "name": "WayForPay", "icon": "💳", "recommended": False},
        "fondy": {"id": "fondy", "name": "Fondy", "icon": "💳", "recommended": False},
    }

    result = []
    for provider in providers:
        info = provider_info.get(provider.value, {"id": provider.value, "name": provider.value.upper(), "icon": "💳", "recommended": False})
        result.append(info)

    return {"providers": result}


# Promo codes
@app.get("/api/promo-codes")
async def get_promo_codes(db: AsyncSession = Depends(get_db)):
    """Get list of all promo codes."""
    service = OrderService(db)
    promos = await service.get_all_promo_codes()
    return [
        {
            "code": p.code,
            "discount_percent": p.discount_percent,
            "discount_fixed": p.discount_fixed,
            "max_uses": p.max_uses,
            "used_count": p.used_count,
            "is_active": p.is_active,
            "expires_at": p.expires_at.isoformat() if p.expires_at else None,
        }
        for p in promos
    ]


# Orders
# Promo code validation
@app.post("/api/orders/validate-promo")
async def validate_promo_code(
    payload: dict,
    db: AsyncSession = Depends(get_db)
):
    """Validate a promo code and return discount amount."""
    code = (payload or {}).get("code", "").strip().upper()
    product_id = (payload or {}).get("product_id")
    if not code:
        raise HTTPException(status_code=400, detail="Укажите промокод")

    service = OrderService(db)
    promo = await service.validate_promo_code(code)
    if not promo:
        raise HTTPException(status_code=400, detail="Неверный или неактивный промокод")

    # Compute discount on the product base price if product_id provided
    discount_amount = 0.0
    if product_id is not None:
        product = await service.get_product(int(product_id))
        if product:
            base = product.price_uah
            discount_amount = base - promo.apply_discount(base)

    return {
        "code": promo.code,
        "discount_amount": round(discount_amount, 2),
        "discount_percent": promo.discount_percent,
        "discount_fixed": promo.discount_fixed,
    }


@app.post("/api/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(order_data: OrderCreate, db: AsyncSession = Depends(get_db)):
    """Create a new order."""
    service = OrderService(db)
    try:
        order = await service.create_order(
            product_id=order_data.product_id,
            pubg_id=order_data.pubg_id,
            quantity=order_data.quantity,
            tip=order_data.tip,
            promo_code=order_data.promo_code,
            email=order_data.email,
            user_id=order_data.user_id,
            items=[i.model_dump() for i in order_data.items] if order_data.items else None,
        )
        return order
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/orders/{order_id}", response_model=OrderStatusResponse)
async def get_order_status(order_id: int, db: AsyncSession = Depends(get_db)):
    """Get order status for polling."""
    service = OrderService(db)
    order = await service.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    return OrderStatusResponse(
        id=order.id,
        status=order.status,
        payment_url=order.payment_url,
        admin_confirmed=order.admin_confirmed
    )


@app.get("/api/orders/user/{user_id}")
async def get_user_orders(user_id: int, db: AsyncSession = Depends(get_db)):
    """Get orders for a specific Telegram user."""
    from sqlalchemy import select, desc
    from backend.models import Order

    result = await db.execute(
        select(Order)
        .where(Order.user_id == user_id)
        .order_by(desc(Order.created_at))
        .limit(20)
    )
    orders = result.scalars().all()

    return [
        {
            "id": o.id,
            "product_id": o.product_id,
            "pubg_id": o.pubg_id,
            "quantity": o.quantity,
            "tip": o.tip,
            "promo_code": o.promo_code,
            "email": o.email,
            "total_amount": o.total_amount,
            "status": o.status.value,
            "payment_provider": o.payment_provider.value if o.payment_provider else None,
            "payment_url": o.payment_url,
            "admin_confirmed": o.admin_confirmed,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "updated_at": o.updated_at.isoformat() if o.updated_at else None,
        }
        for o in orders
    ]


@app.post("/api/orders/{order_id}/pay", response_model=PaymentResponse)
async def create_payment(
    order_id: int,
    payment_data: PaymentCreate,
    db: AsyncSession = Depends(get_db)
):
    """Create payment for order."""
    # Build return and webhook URLs
    base_url = settings.MINI_APP_URL or "http://localhost:8000"
    return_url = f"{base_url}/order/{order_id}?status=return"
    webhook_url = f"{base_url}/api/webhooks/{payment_data.provider.value}"

    service = PaymentService(db)
    try:
        payment_url, payment_id = await service.create_payment(
            order_id=order_id,
            provider=payment_data.provider,
            return_url=return_url,
            webhook_url=webhook_url
        )
        return PaymentResponse(payment_url=payment_url, payment_id=payment_id)
    except PaymentProviderNotConfigured as e:
        provider_name = e.provider.value.upper()
        # Friendly messages for each provider
        messages = {
            "LIQPAY": "Оплата картой (LiqPay) временно недоступна. Обратитесь к администратору для настройки.",
            "NOWPAYMENTS": "Криптовалютная оплата временно недоступна. Обратитесь к администратору.",
            "WAYFORPAY": "WayForPay временно недоступен.",
            "FONDY": "Fondy временно недоступен.",
            "MONOBANK": "Монобанк временно недоступен.",
            "CRYPTOCLOUD": "CryptoCloud временно недоступен.",
        }
        raise HTTPException(
            status_code=503,
            detail=messages.get(provider_name, f"Способ оплаты {provider_name} не настроен. Обратитесь к администратору.")
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Payment creation error: {e}")
        raise HTTPException(status_code=500, detail="Failed to create payment")


# Webhooks
@app.post("/api/webhooks/{provider}", response_model=WebhookResponse)
async def payment_webhook(
    provider: PaymentProvider,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """Handle payment provider webhooks."""
    payload = await request.json()
    headers = dict(request.headers)

    service = PaymentService(db)
    success, order, error = await service.process_webhook(provider, payload, headers)

    if not success:
        logger.warning(f"Webhook verification failed for {provider}: {error}")
        return WebhookResponse(success=False, message=error)

    # If payment successful, notify admin via bot (will be implemented in bot)
    if order and order.status == OrderStatus.PAID:
        logger.info(f"Order {order.id} paid, notifying admin")
        # TODO: Send notification to admin via bot

    return WebhookResponse(success=True, message="OK")


# Admin
@app.post("/api/admin/orders/{order_id}/confirm-delivery", response_model=OrderResponse)
async def confirm_delivery(
    order_id: int,
    request: AdminConfirmRequest,
    db: AsyncSession = Depends(get_db),
    _: bool = Depends(verify_admin_secret)
):
    """Admin confirms UC delivery."""
    service = OrderService(db)
    try:
        order = await service.confirm_delivery(order_id, admin_id="admin")
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")

        # Attempt auto-delivery if configured
        from backend.services import UCDeliveryService
        delivery_service = UCDeliveryService(db)
        await delivery_service.deliver_uc(order_id, admin_id="admin")

        return order
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# Mini App entry point
@app.get("/app", response_class=HTMLResponse)
async def mini_app_entry(request: Request):
    """Serve Mini App HTML without caching so Telegram WebView picks up updates."""
    with open("miniapp/index.html", "r", encoding="utf-8") as f:
        return HTMLResponse(
            content=f.read(),
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0",
            },
        )


@app.get("/order/{order_id}", response_class=HTMLResponse)
async def order_page(order_id: int, request: Request, status: Optional[str] = None):
    """Serve order status page."""
    with open("miniapp/order.html", "r", encoding="utf-8") as f:
        return HTMLResponse(
            content=f.read(),
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0",
            },
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=settings.APP_HOST, port=settings.APP_PORT)
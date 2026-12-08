from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import Optional, List, Tuple
from datetime import datetime
from backend.models import Order, Product, PromoCode, OrderStatus, PaymentProvider, AdminActionLog
from backend.payments import get_provider, PaymentProviderNotConfigured
from backend.config import settings
import json
import logging

logger = logging.getLogger(__name__)


class OrderService:
    """Service for order management."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def sync_catalog(self) -> None:
        """Sync product catalog with current configuration (upsert products)."""
        from scripts.force_seed import seed_products
        await seed_products()

    async def get_products(self, active_only: bool = True) -> List[Product]:
        """Get all products."""
        query = select(Product)
        if active_only:
            query = query.where(Product.is_active == True)
        query = query.order_by(Product.sort_order, Product.uc_amount)
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get_product(self, product_id: int) -> Optional[Product]:
        """Get product by ID."""
        result = await self.session.execute(
            select(Product).where(Product.id == product_id)
        )
        return result.scalar_one_or_none()

    async def get_all_promo_codes(self) -> List[PromoCode]:
        """Get all promo codes."""
        result = await self.session.execute(
            select(PromoCode).order_by(PromoCode.created_at.desc())
        )
        return list(result.scalars().all())

    async def validate_promo_code(self, code: str) -> Optional[PromoCode]:
        """Validate promo code."""
        result = await self.session.execute(
            select(PromoCode).where(PromoCode.code == code)
        )
        promo = result.scalar_one_or_none()
        if promo and promo.is_valid():
            return promo
        return None

    async def calculate_order_total(
        self,
        product: Product,
        quantity: int,
        tip: float,
        promo_code: Optional[str]
    ) -> tuple[float, Optional[PromoCode]]:
        """Calculate order total with tip and promo code."""
        # For custom packages, price is proportional
        if product.is_custom:
            base_price = (product.price_uah / product.uc_amount) * quantity
        else:
            base_price = product.price_uah
            quantity = product.uc_amount

        total = base_price + tip
        promo = None

        if promo_code:
            promo = await self.validate_promo_code(promo_code)
            if promo:
                total = promo.apply_discount(total)

        return max(0, total), promo

    async def _calculate_position_total(
        self,
        product: Product,
        quantity: Optional[int],
        tip_percent: float
    ) -> Tuple[float, int, float]:
        """Return (base_price, effective_quantity, cost_price) for one cart position."""
        if product.is_custom:
            if not quantity:
                raise ValueError("Quantity required for custom package")
            if product.min_uc and quantity < product.min_uc:
                raise ValueError(f"Minimum UC amount is {product.min_uc}")
            if product.max_uc and quantity > product.max_uc:
                raise ValueError(f"Maximum UC amount is {product.max_uc}")
            per_uc = product.price_uah / product.uc_amount
            base_price = per_uc * quantity
            effective_qty = quantity
            # Cost proportional to UC amount
            cost_price = (product.cost_uah / product.uc_amount) * quantity if product.cost_uah else 0
        else:
            quantity = product.uc_amount
            base_price = product.price_uah
            effective_qty = product.uc_amount
            cost_price = product.cost_uah if product.cost_uah else 0

        tip_amount = base_price * (tip_percent / 100)
        return base_price + tip_amount, effective_qty, cost_price

    async def create_order(
        self,
        product_id: int,
        pubg_id: str,
        quantity: Optional[int],
        tip: float,
        promo_code: Optional[str],
        email: Optional[str],
        user_id: Optional[int] = None,
        items: Optional[List[dict]] = None,
    ) -> Order:
        """Create a new order (supports single product or cart)."""

        # --- Cart mode: multiple positions ---
        if items:
            position_totals = []
            position_costs = []
            snapshot_items = []
            for item in items:
                prod = await self.get_product(item["product_id"])
                if not prod:
                    raise ValueError(f"Product not found: {item['product_id']}")
                position_total, effective_qty, position_cost = await self._calculate_position_total(
                    prod, item.get("quantity"), tip
                )
                position_totals.append(position_total)
                position_costs.append(position_cost)
                snapshot_items.append({
                    "product_id": prod.id,
                    "uc_amount": effective_qty,
                    "name": prod.name,
                    "price_uah": round(position_total, 2),
                    "cost_uah": round(position_cost, 2) if position_cost else None,
                })

            base_sum = sum(position_totals)
            cost_sum = sum(position_costs) if position_costs else 0
            promo = None
            if promo_code:
                promo = await self.validate_promo_code(promo_code)
                if promo:
                    base_sum = promo.apply_discount(base_sum)

            total_amount = max(0, base_sum)
            # Profit = client paid - cost (after promo discount)
            profit_amount = total_amount - cost_sum if cost_sum else None

            order = Order(
                product_id=items[0]["product_id"],
                pubg_id=pubg_id,
                quantity=sum(s["uc_amount"] for s in snapshot_items),
                tip=tip,
                promo_code=promo_code if promo else None,
                email=email,
                total_amount=total_amount,
                cost_amount=cost_sum if cost_sum else None,
                profit_amount=profit_amount,
                status=OrderStatus.PENDING,
                user_id=user_id,
                items_json=json.dumps(snapshot_items, ensure_ascii=False),
                midasbuy_status="queued",  # Awaiting Midasbuy fulfillment
            )
        else:
            # --- Single product mode (backward compatible) ---
            product = await self.get_product(product_id)
            if not product:
                raise ValueError("Product not found")

            total_amount, promo = await self.calculate_order_total(
                product, quantity, tip, promo_code
            )
            cost_amount = product.cost_uah if product.cost_uah else None
            profit_amount = total_amount - cost_amount if cost_amount else None

            # For non-custom packages, quantity should be the product's uc_amount
            order_quantity = quantity if product.is_custom else product.uc_amount

            order = Order(
                product_id=product_id,
                pubg_id=pubg_id,
                quantity=order_quantity,
                tip=tip,
                promo_code=promo_code if promo else None,
                email=email,
                total_amount=total_amount,
                cost_amount=cost_amount,
                profit_amount=profit_amount,
                status=OrderStatus.PENDING,
                user_id=user_id,
                items_json=None,
                midasbuy_status="queued",
            )

        self.session.add(order)
        await self.session.flush()

        # Increment promo code usage
        if promo:
            promo.used_count += 1

        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def get_order(self, order_id: int) -> Optional[Order]:
        """Get order by ID."""
        result = await self.session.execute(
            select(Order).where(Order.id == order_id)
        )
        return result.scalar_one_or_none()

    async def get_order_with_product(self, order_id: int) -> Optional[Order]:
        """Get order with product loaded."""
        result = await self.session.execute(
            select(Order)
            .options(selectinload(Order.product))
            .where(Order.id == order_id)
        )
        return result.scalar_one_or_none()

    async def update_order_payment(
        self,
        order_id: int,
        provider: PaymentProvider,
        payment_id: str,
        payment_url: str
    ) -> Optional[Order]:
        """Update order with payment info."""
        order = await self.get_order(order_id)
        if not order:
            return None

        order.payment_provider = provider
        order.payment_id = payment_id
        order.payment_url = payment_url
        order.status = OrderStatus.PENDING  # Still pending until webhook confirms
        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def update_order_status(
        self,
        order_id: int,
        status: OrderStatus,
        payment_id: Optional[str] = None
    ) -> Optional[Order]:
        """Update order status."""
        order = await self.get_order(order_id)
        if not order:
            return None

        order.status = status
        if payment_id:
            order.payment_id = payment_id

        if status == OrderStatus.PAID:
            # Notify admin - this will be handled by the bot
            pass

        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def confirm_delivery(self, order_id: int, admin_id: str) -> Optional[Order]:
        """Confirm UC delivery by admin."""
        order = await self.get_order(order_id)
        if not order:
            return None

        if order.status != OrderStatus.PAID:
            raise ValueError(f"Order must be in 'paid' status, current: {order.status}")

        order.status = OrderStatus.DELIVERING
        order.admin_confirmed = True
        order.confirmed_at = datetime.utcnow()

        # Log admin action
        log = AdminActionLog(
            order_id=order_id,
            action="confirm_delivery",
            admin_id=admin_id,
            details="Admin confirmed UC delivery"
        )
        self.session.add(log)

        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def mark_delivered(self, order_id: int) -> Optional[Order]:
        """Mark order as delivered."""
        order = await self.get_order(order_id)
        if not order:
            return None

        order.status = OrderStatus.DELIVERED
        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def mark_failed(self, order_id: int, reason: str = "") -> Optional[Order]:
        """Mark order as failed."""
        order = await self.get_order(order_id)
        if not order:
            return None

        order.status = OrderStatus.FAILED
        await self.session.commit()
        await self.session.refresh(order)
        return order


class PaymentService:
    """Service for payment processing."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_available_providers(self) -> List[PaymentProvider]:
        """Get list of available (configured) payment providers - Ukrainian methods + USDT only."""
        from backend.config import settings

        available = []

        # LiqPay - Ukrainian card payments (Visa/Mastercard UAH)
        if settings.LIQPAY_PUBLIC_KEY and settings.LIQPAY_PRIVATE_KEY:
            available.append(PaymentProvider.LIQPAY)

        # Monobank - Ukrainian bank payments
        if settings.MONOBANK_API_TOKEN:
            available.append(PaymentProvider.MONOBANK)

        # NOWPayments - Crypto (USDT)
        if settings.NOWPAYMENTS_API_KEY and settings.NOWPAYMENTS_IPN_SECRET:
            available.append(PaymentProvider.NOWPAYMENTS)

        # CryptoCloud - Crypto (USDT)
        if settings.CRYPTOCLOUD_API_KEY and settings.CRYPTOCLOUD_SHOP_ID:
            available.append(PaymentProvider.CRYPTOCLOUD)

        # WayForPay - Only if explicitly configured (not Ukrainian-focused)
        if settings.WAYFORPAY_MERCHANT_ACCOUNT and settings.WAYFORPAY_MERCHANT_SECRET:
            available.append(PaymentProvider.WAYFORPAY)

        # Fondy - Only if explicitly configured
        if settings.FONDY_MERCHANT_ID and settings.FONDY_SECRET_KEY:
            available.append(PaymentProvider.FONDY)

        return available

    async def create_payment(
        self,
        order_id: int,
        provider: PaymentProvider,
        return_url: str,
        webhook_url: str
    ) -> tuple[str, str]:
        """Create payment and return (payment_url, payment_id)."""
        order = await self.session.execute(
            select(Order).options(selectinload(Order.product)).where(Order.id == order_id)
        )
        order = order.scalar_one_or_none()
        if not order:
            raise ValueError("Order not found")

        # Validate provider is available
        available = await self.get_available_providers()
        if provider not in available:
            raise ValueError(f"Payment provider {provider.value} is not available")

        provider_instance = get_provider(provider)

        description = f"UC {order.quantity} for PUBG ID {order.pubg_id}"
        metadata = {
            "order_id": order_id,
            "pubg_id": order.pubg_id,
            "uc_amount": order.quantity,
        }

        result = await provider_instance.create_payment(
            order_id=order_id,
            amount=order.total_amount,
            description=description,
            return_url=return_url,
            webhook_url=webhook_url,
            metadata=metadata
        )

        # Update order with payment info
        await OrderService(self.session).update_order_payment(
            order_id, provider, result.payment_id, result.payment_url
        )

        return result.payment_url, result.payment_id

    async def process_webhook(
        self,
        provider: PaymentProvider,
        payload: dict,
        headers: dict
    ) -> tuple[bool, Optional[Order], Optional[str]]:
        """Process payment webhook. Returns (success, order, error_message)."""
        provider_instance = get_provider(provider)

        try:
            verification = await provider_instance.verify_webhook(payload, headers)
        except Exception as e:
            logger.error(f"Webhook verification error for {provider}: {e}")
            return False, None, f"Verification error: {e}"

        if not verification.is_valid:
            return False, None, verification.error or "Invalid webhook"

        if not verification.order_id:
            return False, None, "Order ID not found in webhook"

        order = await OrderService(self.session).get_order(verification.order_id)
        if not order:
            return False, None, "Order not found"

        # Update order status based on webhook
        if verification.status == "paid":
            await OrderService(self.session).update_order_status(
                verification.order_id, OrderStatus.PAID, verification.payment_id
            )
            # Notify admin about paid order with profit info
            from bot.main import notify_admin_new_order
            updated_order = await OrderService(self.session).get_order(verification.order_id)
            if updated_order:
                profit = updated_order.profit_amount or 0
                await notify_admin_new_order(
                    order_id=updated_order.id,
                    pubg_id=updated_order.pubg_id,
                    uc_amount=updated_order.quantity,
                    client_uah=updated_order.total_amount,
                    profit_uah=profit
                )
        elif verification.status == "failed":
            await OrderService(self.session).mark_failed(
                verification.order_id, "Payment failed"
            )

        return True, order, None


class UCDeliveryService:
    """Service for UC delivery - currently manual, designed for future automation."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def deliver_uc(self, order_id: int, admin_id: str) -> bool:
        """Deliver UC to user.

        Current implementation: Manual confirmation only.
        Future: Call external UC supplier API.

        To automate:
        1. Implement UC supplier API client
        2. Replace this method with API call
        3. Handle response and update order status
        """
        order_service = OrderService(self.session)

        # Verify order is paid and admin confirmed
        order = await order_service.get_order(order_id)
        if not order:
            raise ValueError("Order not found")

        if order.status != OrderStatus.PAID:
            raise ValueError(f"Order must be paid, current status: {order.status}")

        if not order.admin_confirmed:
            raise ValueError("Admin must confirm delivery first")

        # TODO: When UC supplier API is available, replace with:
        # supplier = UCSupplierClient()
        # result = await supplier.deliver_uc(
        #     pubg_id=order.pubg_id,
        #     uc_amount=order.quantity,
        #     order_id=order_id
        # )
        # if result.success:
        #     await order_service.mark_delivered(order_id)
        #     return True
        # else:
        #     await order_service.mark_failed(order_id, result.error)
        #     return False

        # For now, manual delivery - admin confirms via API
        await order_service.mark_delivered(order_id)
        return True

    async def auto_deliver_if_enabled(self, order_id: int) -> bool:
        """Attempt auto-delivery if supplier API is configured."""
        if not settings.UC_SUPPLIER_API_URL or not settings.UC_SUPPLIER_API_KEY:
            return False  # Auto-delivery not configured

        # TODO: Implement when supplier API is available
        # For now, return False to fall back to manual
        return False
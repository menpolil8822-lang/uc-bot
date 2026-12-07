#!/usr/bin/env python3
"""
Force seed script - adds missing products and promo codes without skipping if some exist.
"""
import asyncio
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.database import init_db, async_session_maker
from backend.models import Product, PromoCode
from sqlalchemy import select


async def seed_products():
    """Seed demo UC packages with Midasbuy cost and profit."""
    async with async_session_maker() as session:
        # Check existing products
        result = await session.execute(select(Product))
        existing = result.scalars().all()
        existing_uc = {p.uc_amount for p in existing}

        print(f"Existing products: {len(existing)} (UC amounts: {sorted(existing_uc)})")

        # ACTUAL PRICES from client - UAH pricing with Midasbuy cost/profit
        products = [
            Product(
                uc_amount=60,
                name="60 UC",
                description="Мини пакет — для небольших покупок",
                price_uah=49.00,
                cost_uah=35.00,
                profit_uah=14.00,
                midasbuy_product_id="PUBG_60UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_60UC",
                is_custom=False,
                is_active=True,
                sort_order=1
            ),
            Product(
                uc_amount=325,
                name="325 UC",
                description="300 + 25 UC бонус",
                price_uah=230.00,
                cost_uah=170.00,
                profit_uah=60.00,
                midasbuy_product_id="PUBG_325UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_325UC",
                is_custom=False,
                is_active=True,
                sort_order=2
            ),
            Product(
                uc_amount=660,
                name="660 UC",
                description="600 + 60 UC бонус",
                price_uah=460.00,
                cost_uah=340.00,
                profit_uah=120.00,
                midasbuy_product_id="PUBG_660UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_660UC",
                is_custom=False,
                is_active=True,
                sort_order=3
            ),
            Product(
                uc_amount=1800,
                name="1800 UC",
                description="1500 + 300 UC бонус",
                price_uah=1150.00,
                cost_uah=850.00,
                profit_uah=300.00,
                midasbuy_product_id="PUBG_1800UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_1800UC",
                is_custom=False,
                is_active=True,
                sort_order=4
            ),
            Product(
                uc_amount=3850,
                name="3850 UC",
                description="3000 + 850 UC бонус",
                price_uah=2300.00,
                cost_uah=1700.00,
                profit_uah=600.00,
                midasbuy_product_id="PUBG_3850UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_3850UC",
                is_custom=False,
                is_active=True,
                sort_order=5
            ),
            Product(
                uc_amount=8100,
                name="8100 UC",
                description="6000 + 2100 UC бонус",
                price_uah=4600.00,
                cost_uah=3400.00,
                profit_uah=1200.00,
                midasbuy_product_id="PUBG_8100UC",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_8100UC",
                is_custom=False,
                is_active=True,
                sort_order=6
            ),
            Product(
                uc_amount=1000,
                name="Своё количество",
                description="Введите нужное количество UC (от 60 до 10000)",
                price_uah=500.00,
                cost_uah=375.00,
                profit_uah=125.00,
                midasbuy_product_id="PUBG_CUSTOM",
                midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_CUSTOM",
                is_custom=True,
                min_uc=60,
                max_uc=10000,
                is_active=True,
                sort_order=7
            ),
        ]

        added = 0
        for product in products:
            if product.uc_amount not in existing_uc:
                session.add(product)
                added += 1
                print(f"  Adding: {product.name} ({product.uc_amount} UC)")

        if added:
            await session.commit()
            print(f"[OK] Added {added} new products with Midasbuy cost/profit")
        else:
            print("[OK] All products already exist")
        print("[WARNING] Prices are PLACEHOLDERS! Replace with real prices from client.")


async def seed_promo_codes():
    """Seed demo promo codes."""
    async with async_session_maker() as session:
        result = await session.execute(select(PromoCode))
        existing = result.scalars().all()
        existing_codes = {p.code for p in existing}

        print(f"Existing promo codes: {len(existing)} ({sorted(existing_codes)})")

        promos = [
            PromoCode(
                code="WELCOME10",
                discount_percent=10.0,
                max_uses=100,
                is_active=True
            ),
            PromoCode(
                code="UC2024",
                discount_fixed=50.0,
                max_uses=50,
                is_active=True
            ),
            PromoCode(
                code="VIP20",
                discount_percent=20.0,
                max_uses=10,
                is_active=True
            ),
        ]

        added = 0
        for promo in promos:
            if promo.code not in existing_codes:
                session.add(promo)
                added += 1
                print(f"  Adding promo: {promo.code}")

        if added:
            await session.commit()
            print(f"[OK] Added {added} new promo codes")
        else:
            print("[OK] All promo codes already exist")


async def main():
    print("[FORCE-SEED] Initializing database...")
    await init_db()

    print("[FORCE-SEED] Seeding products...")
    await seed_products()

    print("[FORCE-SEED] Seeding promo codes...")
    await seed_promo_codes()

    print("[FORCE-SEED] Database seeding complete!")


if __name__ == "__main__":
    asyncio.run(main())
#!/usr/bin/env python3
"""
Database seeding script for UC Bot.

Populates the database with demo UC packages.
PRICES ARE PLACEHOLDERS - REPLACE WITH REAL PRICES FROM CLIENT BEFORE PRODUCTION.

Midasbuy wholesale prices (approximate, for margin calculation):
- 60 UC: ~25 UAH wholesale → sell at 35 UAH (profit 10 UAH, margin 40%)
- 325 UC: ~135 UAH wholesale → sell at 165 UAH (profit 30 UAH, margin 22%)
- 660 UC: ~260 UAH wholesale → sell at 320 UAH (profit 60 UAH, margin 23%)
- 1800 UC: ~680 UAH wholesale → sell at 850 UAH (profit 170 UAH, margin 25%)
- 3850 UC: ~1400 UAH wholesale → sell at 1800 UAH (profit 400 UAH, margin 29%)
- 8100 UC: ~2900 UAH wholesale → sell at 3600 UAH (profit 700 UAH, margin 28%)
- Custom: ~0.38 UAH per UC wholesale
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
        # Check if products already exist
        result = await session.execute(select(Product))
        existing = result.scalars().all()
        if existing:
            print(f"Database already has {len(existing)} products. Skipping seed.")
            return

        # Demo products with Midasbuy wholesale cost and calculated profit
        # PRICES ARE PLACEHOLDERS - REPLACE WITH REAL PRICES FROM CLIENT
        products = [
            Product(
                uc_amount=60,
                name="60 UC",
                description="Мини пакет — для небольших покупок",
                price_uah=35.00,   # Sale price
                cost_uah=25.00,    # Midasbuy wholesale
                profit_uah=10.00,  # Profit per unit
                is_custom=False,
                is_active=True,
                sort_order=1
            ),
            Product(
                uc_amount=325,
                name="325 UC",
                description="Популярный выбор — оптимальное соотношение цена/количество",
                price_uah=165.00,
                cost_uah=135.00,
                profit_uah=30.00,
                is_custom=False,
                is_active=True,
                sort_order=2
            ),
            Product(
                uc_amount=660,
                name="660 UC",
                description="Выгодный пакет — с бонусом 60 UC",
                price_uah=320.00,
                cost_uah=260.00,
                profit_uah=60.00,
                is_custom=False,
                is_active=True,
                sort_order=3
            ),
            Product(
                uc_amount=1800,
                name="1800 UC",
                description="Максимум выгоды — лучшая цена за 1 UC",
                price_uah=850.00,
                cost_uah=680.00,
                profit_uah=170.00,
                is_custom=False,
                is_active=True,
                sort_order=4
            ),
            Product(
                uc_amount=3850,
                name="3850 UC",
                description="Мега пакет — максимальная выгода для постоянных игроков",
                price_uah=1800.00,
                cost_uah=1400.00,
                profit_uah=400.00,
                is_custom=False,
                is_active=True,
                sort_order=5
            ),
            Product(
                uc_amount=8100,
                name="8100 UC",
                description="Ультра пакет — для кланов и стримеров",
                price_uah=3600.00,
                cost_uah=2900.00,
                profit_uah=700.00,
                is_custom=False,
                is_active=True,
                sort_order=6
            ),
            Product(
                uc_amount=1000,  # Base for calculation
                name="Своё количество",
                description="Введите нужное количество UC (от 60 до 10000)",
                price_uah=500.00,   # Price per 1000 UC for calculation
                cost_uah=380.00,    # Cost per 1000 UC
                profit_uah=120.00,  # Profit per 1000 UC
                is_custom=True,
                min_uc=60,
                max_uc=10000,
                is_active=True,
                sort_order=7
            ),
        ]

        for product in products:
            session.add(product)

        await session.commit()
        print(f"[OK] Seeded {len(products)} products with Midasbuy cost/profit")
        print("[WARNING] Prices are PLACEHOLDERS! Replace with real prices from client.")


async def seed_promo_codes():
    """Seed demo promo codes."""
    async with async_session_maker() as session:
        result = await session.execute(select(PromoCode))
        existing = result.scalars().all()
        if existing:
            print(f"Database already has {len(existing)} promo codes. Skipping seed.")
            return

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

        for promo in promos:
            session.add(promo)

        await session.commit()
        print(f"[OK] Seeded {len(promos)} promo codes")


async def main():
    print("[SEED] Initializing database...")
    await init_db()

    print("[SEED] Seeding products...")
    await seed_products()

    print("[SEED] Seeding promo codes...")
    await seed_promo_codes()

    print("[SEED] Database seeding complete!")
    print("")
    print("Next steps:")
    print("  1. Copy .env.example to .env and fill in your credentials")
    print("  2. Run: docker-compose up --build")
    print("  3. Open Mini App at http://localhost:8000/app")


if __name__ == "__main__":
    asyncio.run(main())
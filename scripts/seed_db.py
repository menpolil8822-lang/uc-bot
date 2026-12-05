#!/usr/bin/env python3
"""
Database seeding script for UC Bot.

Populates the database with demo UC packages.
PRICES ARE PLACEHOLDERS - REPLACE WITH REAL PRICES FROM CLIENT BEFORE PRODUCTION.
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
    """Seed demo UC packages."""
    async with async_session_maker() as session:
        # Check if products already exist
        result = await session.execute(select(Product))
        existing = result.scalars().all()
        if existing:
            print(f"Database already has {len(existing)} products. Skipping seed.")
            return

        # Demo products - PRICES ARE PLACEHOLDERS
        # TODO: Replace with real prices from client
        products = [
            Product(
                uc_amount=60,
                name="60 UC",
                description="Мини пакет — для небольших покупок",
                price_uah=35.00,  # PLACEHOLDER
                is_custom=False,
                is_active=True,
                sort_order=1
            ),
            Product(
                uc_amount=325,
                name="325 UC",
                description="Популярный выбор — оптимальное соотношение цена/количество",
                price_uah=165.00,  # PLACEHOLDER
                is_custom=False,
                is_active=True,
                sort_order=2
            ),
            Product(
                uc_amount=660,
                name="660 UC",
                description="Выгодный пакет — с бонусом 60 UC",
                price_uah=320.00,  # PLACEHOLDER
                is_custom=False,
                is_active=True,
                sort_order=3
            ),
            Product(
                uc_amount=1800,
                name="1800 UC",
                description="Максимум выгоды — лучшая цена за 1 UC",
                price_uah=850.00,  # PLACEHOLDER
                is_custom=False,
                is_active=True,
                sort_order=4
            ),
            Product(
                uc_amount=1000,  # Base for calculation
                name="Своё количество",
                description="Введите нужное количество UC (от 60 до 10000)",
                price_uah=500.00,  # PLACEHOLDER - price per 1000 UC for calculation
                is_custom=True,
                min_uc=60,
                max_uc=10000,
                is_active=True,
                sort_order=5
            ),
        ]

        for product in products:
            session.add(product)

        await session.commit()
        print(f"[OK] Seeded {len(products)} products")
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
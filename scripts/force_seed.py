#!/usr/bin/env python3
"""
Force seed script - adds missing products and promo codes without skipping if some exist.
Uses USD_TO_UAH_RATE for Midasbuy cost calculation.
"""
import asyncio
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.database import init_db, async_session_maker
from backend.models import Product, PromoCode
from backend.config import settings
from sqlalchemy import select


# Midasbuy USD base prices (official pricing)
MIDASBUY_USD_PRICES = {
    325: 4.99,
    660: 9.99,
    1800: 24.99,
    3850: 49.99,
    8100: 99.99,
    16200: 199.98,
    24300: 299.97,
    32400: 399.96,
    40500: 499.95,
    81000: 999.90,
}

# Exact client UAH prices
# Based on the user's price list (325=225 ... 81000=41999), rounded up where
# the photo price would sell below Midasbuy cost (at USD_TO_UAH_RATE=45.50),
# then padded ~4-5% on top of cost as a safety margin for rate fluctuation
# and payment fees.
CLIENT_UAH_PRICES = {
    325: 240.00,
    660: 475.00,
    1800: 1190.00,
    3850: 2370.00,
    8100: 4740.00,
    16200: 9500.00,
    24300: 14300.00,
    32400: 19000.00,
    40500: 23800.00,
    81000: 47400.00,
}

# Package descriptions with bonus info
PACKAGE_DESCRIPTIONS = {
    325: "300 + 25 UC бонус",
    660: "600 + 60 UC бонус",
    1800: "1500 + 300 UC бонус",
    3850: "3000 + 850 UC бонус",
    8100: "6000 + 2100 UC бонус",
    16200: "12000 + 4200 UC бонус",
    24300: "18000 + 6300 UC бонус",
    32400: "24000 + 8400 UC бонус",
    40500: "30000 + 10500 UC бонус",
    81000: "60000 + 21000 UC бонус",
}


def calculate_midasbuy_cost(uc_amount: int) -> float:
    """Calculate Midasbuy cost in UAH based on USD price and rate."""
    usd_price = MIDASBUY_USD_PRICES.get(uc_amount, 0)
    return round(usd_price * settings.USD_TO_UAH_RATE, 2)


# Canonical active catalog: these UC amounts stay active, everything else is deactivated
ACTIVE_UC_AMOUNTS = [325, 660, 1800, 3850, 8100, 16200, 24300, 32400, 40500, 81000]


async def seed_products():
    """Seed UC packages with exact UAH prices and Midasbuy costs.

    Also deactivates any stale products not in the canonical list
    (e.g. legacy 60 UC package or old custom package duplicates).
    """
    async with async_session_maker() as session:
        # Check existing products
        result = await session.execute(select(Product))
        existing = result.scalars().all()
        existing_uc = {p.uc_amount for p in existing}

        print(f"Existing products: {len(existing)} (UC amounts: {sorted(existing_uc)})")

        # Deactivate stale products that are not part of the canonical catalog
        for p in existing:
            if p.uc_amount not in ACTIVE_UC_AMOUNTS and p.is_active:
                p.is_active = False
                print(f"  Deactivating stale: {p.name} (ID={p.id}, uc_amount={p.uc_amount})")

        rate = settings.USD_TO_UAH_RATE
        print(f"Using USD_TO_UAH_RATE = {rate}")

        # Build product list with exact prices
        products = []
        sort_order = 1

        for uc_amount in [325, 660, 1800, 3850, 8100, 16200, 24300, 32400, 40500, 81000]:
            price_uah = CLIENT_UAH_PRICES[uc_amount]
            cost_uah = calculate_midasbuy_cost(uc_amount)
            profit_uah = round(price_uah - cost_uah, 2)
            description = PACKAGE_DESCRIPTIONS[uc_amount]
            midasbuy_id = f"PUBG_{uc_amount}UC"

            product = Product(
                uc_amount=uc_amount,
                name=f"{uc_amount} UC",
                description=description,
                price_uah=price_uah,
                cost_uah=cost_uah,
                profit_uah=profit_uah,
                midasbuy_product_id=midasbuy_id,
                midasbuy_url=f"https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId={midasbuy_id}",
                is_custom=False,
                is_active=True,
                sort_order=sort_order
            )
            products.append(product)
            sort_order += 1

        # Custom package
        custom_base_uc = 8100  # Base for proportional pricing
        custom_price_uah = CLIENT_UAH_PRICES[custom_base_uc]
        custom_cost_uah = calculate_midasbuy_cost(custom_base_uc)
        custom_profit_uah = round(custom_price_uah - custom_cost_uah, 2)

        products.append(Product(
            uc_amount=custom_base_uc,
            name="Своё количество",
            description=f"Введите нужное количество UC (от 325 до 81000)",
            price_uah=custom_price_uah,
            cost_uah=custom_cost_uah,
            profit_uah=custom_profit_uah,
            midasbuy_product_id="PUBG_CUSTOM",
            midasbuy_url="https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_CUSTOM",
            is_custom=True,
            min_uc=325,
            max_uc=81000,
            is_active=True,
            sort_order=sort_order
        ))

        added = 0
        updated = 0
        for product in products:
            # Match on (uc_amount, is_custom): a fixed 8100 UC package and the
            # custom entry (based on 8100 UC) are different products.
            existing_product = next(
                (p for p in existing
                 if p.uc_amount == product.uc_amount and p.is_custom == product.is_custom),
                None
            )
            if existing_product is None:
                session.add(product)
                added += 1
                print(f"  Adding: {product.name} ({product.uc_amount} UC) — {product.price_uah} UAH (cost: {product.cost_uah} UAH, profit: {product.profit_uah} UAH)")
            else:
                # Update existing product prices
                existing_product.price_uah = product.price_uah
                existing_product.cost_uah = product.cost_uah
                existing_product.profit_uah = product.profit_uah
                existing_product.description = product.description
                existing_product.name = product.name
                existing_product.midasbuy_product_id = product.midasbuy_product_id
                existing_product.midasbuy_url = product.midasbuy_url
                existing_product.min_uc = product.min_uc
                existing_product.max_uc = product.max_uc
                existing_product.is_active = product.is_active
                existing_product.sort_order = product.sort_order
                updated += 1
                print(f"  Updating: {product.name} ({product.uc_amount} UC) — {product.price_uah} UAH (cost: {product.cost_uah} UAH, profit: {product.profit_uah} UAH)")

        if added or updated:
            await session.commit()
            print(f"[OK] Added {added}, updated {updated} products with Midasbuy cost/profit")
        else:
            print("[OK] All products already exist")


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
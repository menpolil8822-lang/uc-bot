#!/usr/bin/env python3
"""
Update existing products with Midasbuy cost/profit data AND correct sale prices.
"""
import asyncio
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.database import init_db, async_session_maker
from backend.models import Product
from sqlalchemy import select, update


async def update_products():
    """Update products with Midasbuy wholesale cost, profit, and correct sale prices."""
    async with async_session_maker() as session:
        # Update each product with Midasbuy data AND correct client prices
        updates = {
            1: {"price_uah": 49.00, "cost_uah": 35.00, "profit_uah": 14.00, "midasbuy_product_id": "PUBG_60UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_60UC"},
            2: {"price_uah": 230.00, "cost_uah": 170.00, "profit_uah": 60.00, "midasbuy_product_id": "PUBG_325UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_325UC"},
            3: {"price_uah": 460.00, "cost_uah": 340.00, "profit_uah": 120.00, "midasbuy_product_id": "PUBG_660UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_660UC"},
            4: {"price_uah": 1150.00, "cost_uah": 850.00, "profit_uah": 300.00, "midasbuy_product_id": "PUBG_1800UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_1800UC"},
            5: {"price_uah": 500.00, "cost_uah": 375.00, "profit_uah": 125.00, "midasbuy_product_id": "PUBG_CUSTOM", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_CUSTOM", "sort_order": 7},
            6: {"price_uah": 2300.00, "cost_uah": 1700.00, "profit_uah": 600.00, "midasbuy_product_id": "PUBG_3850UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_3850UC"},
            7: {"price_uah": 4600.00, "cost_uah": 3400.00, "profit_uah": 1200.00, "midasbuy_product_id": "PUBG_8100UC", "midasbuy_url": "https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_8100UC"},
        }

        for product_id, data in updates.items():
            result = await session.execute(select(Product).where(Product.id == product_id))
            product = result.scalar_one_or_none()
            if product:
                for key, value in data.items():
                    setattr(product, key, value)
                print(f"Updated product {product_id}: {data}")
            else:
                print(f"Product {product_id} not found")

        await session.commit()
        print("\nAll products updated successfully!")


async def main():
    print("[UPDATE] Initializing database...")
    await init_db()
    print("[UPDATE] Updating products with Midasbuy data and correct prices...")
    await update_products()
    print("[UPDATE] Done!")


if __name__ == "__main__":
    asyncio.run(main())
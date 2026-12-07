#!/usr/bin/env python3
"""Add missing 3850 UC and 8100 UC packages to Railway database."""
import asyncio
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.database import init_db, async_session_maker
from backend.models import Product
from sqlalchemy import select


async def add_missing():
    await init_db()
    async with async_session_maker() as session:
        result = await session.execute(select(Product).where(Product.uc_amount.in_([3850, 8100])))
        existing = result.scalars().all()
        existing_uc = {p.uc_amount for p in existing}

        to_add = []
        if 3850 not in existing_uc:
            to_add.append(Product(
                uc_amount=3850, name='3850 UC',
                description='Мега пакет — максимальная выгода для постоянных игроков',
                price_uah=1800.00, cost_uah=1400.00, profit_uah=400.00,
                midasbuy_product_id='PUBG_3850UC',
                midasbuy_url='https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_3850UC',
                is_custom=False, is_active=True, sort_order=5
            ))
        if 8100 not in existing_uc:
            to_add.append(Product(
                uc_amount=8100, name='8100 UC',
                description='Ультра пакет — для кланов и стримеров',
                price_uah=3600.00, cost_uah=2900.00, profit_uah=700.00,
                midasbuy_product_id='PUBG_8100UC',
                midasbuy_url='https://www.midasbuy.com/midasbuy/goods/goodsDetail?goodsId=PUBG_8100UC',
                is_custom=False, is_active=True, sort_order=6
            ))

        if to_add:
            for p in to_add:
                session.add(p)
            await session.commit()
            print(f'Added {len(to_add)} products: {[p.name for p in to_add]}')
        else:
            print('Products already exist')


if __name__ == '__main__':
    asyncio.run(add_missing())

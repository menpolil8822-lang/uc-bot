import asyncio
import sys
sys.path.insert(0, '/app')

from backend.database import init_db, async_session_maker
from backend.models import Product
from sqlalchemy import select

async def cleanup():
    await init_db()
    async with async_session_maker() as session:
        result = await session.execute(select(Product))
        products = result.scalars().all()
        for p in products:
            print(f'ID={p.id}, uc_amount={p.uc_amount}, name={p.name}, is_custom={p.is_custom}, is_active={p.is_active}')

        to_deactivate = [60, 1000, 8100]
        for uc in to_deactivate:
            result = await session.execute(select(Product).where(Product.uc_amount == uc))
            for p in result.scalars().all():
                p.is_active = False
                print(f'Deactivating: {p.name} ({p.uc_amount} UC)')
        await session.commit()
        print('Done')

asyncio.run(cleanup())
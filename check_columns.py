import asyncio
from sqlalchemy import text
from backend.database import init_db, async_session_maker

async def check():
    await init_db()
    async with async_session_maker() as session:
        # Check orders table
        result = await session.execute(text("PRAGMA table_info(orders)"))
        cols = [row[1] for row in result.fetchall()]
        print('Orders table columns:')
        for c in sorted(cols):
            print(f'  {c}')

        # Check products table
        result = await session.execute(text("PRAGMA table_info(products)"))
        cols = [row[1] for row in result.fetchall()]
        print('\nProducts table columns:')
        for c in sorted(cols):
            print(f'  {c}')

asyncio.run(check())
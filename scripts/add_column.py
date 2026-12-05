import os
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import asyncio


async def test():
    db_url = os.environ.get('DATABASE_URL', '')
    if db_url.startswith('postgresql://') and not db_url.startswith('postgresql+asyncpg://'):
        db_url = db_url.replace('postgresql://', 'postgresql+asyncpg://', 1)
    print(f'Connecting with: {db_url}')
    engine = create_async_engine(db_url, echo=False)
    async with engine.begin() as conn:
        result = await conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'orders'"))
        for row in result:
            print(f'Column: {row[0]}')
        try:
            await conn.execute(text('ALTER TABLE orders ADD COLUMN user_id INTEGER'))
            print('Added user_id column')
        except Exception as e:
            print(f'Column may already exist: {e}')
        try:
            await conn.execute(text('CREATE INDEX ix_orders_user_id ON orders (user_id)'))
            print('Created index')
        except Exception as e:
            print(f'Index may already exist: {e}')
    await engine.dispose()


asyncio.run(test())
print('DONE')
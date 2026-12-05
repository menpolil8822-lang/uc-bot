import os
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import asyncio

async def check():
    db_url = os.environ.get('DATABASE_URL', '')
    if db_url.startswith('postgresql://') and not db_url.startswith('postgresql+asyncpg://'):
        db_url = db_url.replace('postgresql://', 'postgresql+asyncpg://', 1)
    print('Connecting...')
    engine = create_async_engine(db_url, echo=False)
    async with engine.begin() as conn:
        result = await conn.execute(text("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'orders'"))
        for row in result:
            print(f'{row[0]}: {row[1]}')
    await engine.dispose()
    print('Done')

asyncio.run(check())
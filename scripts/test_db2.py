import os
import asyncpg
import asyncio

async def test():
    db_url = os.environ.get('DATABASE_URL', '')
    print(f'DATABASE_URL: {db_url}')
    try:
        conn = await asyncpg.connect(db_url, timeout=10)
        print("Connected!")
        columns = await conn.fetch('SELECT column_name, data_type FROM information_schema.columns WHERE table_name = \'orders\'')
        for col in columns:
            print(f'{col["column_name"]}: {col["data_type"]}')
        await conn.close()
    except Exception as e:
        print(f'Error: {type(e).__name__}: {e}')

asyncio.run(test())
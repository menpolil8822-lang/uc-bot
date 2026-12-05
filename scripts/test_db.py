import asyncpg
import asyncio

async def test():
    print("Starting...")
    try:
        conn = await asyncpg.connect('postgresql://postgres:giwoQSSHrdjdrgdWzzGiRXjFPKIwHrGV@postgres-wu8j.railway.internal:5432/railway', timeout=10)
        print("Connected!")
        columns = await conn.fetch('SELECT column_name, data_type FROM information_schema.columns WHERE table_name = \'orders\'')
        for col in columns:
            print(f'{col["column_name"]}: {col["data_type"]}')
        await conn.close()
    except Exception as e:
        print(f'Error: {type(e).__name__}: {e}')

asyncio.run(test())
import asyncio
import os
from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./data/uc_bot.db")

# Convert postgresql:// to postgresql+asyncpg:// for async driver
if DATABASE_URL.startswith("postgresql://") and not DATABASE_URL.startswith("postgresql+asyncpg://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

async def add_user_id_column():
    engine = create_async_engine(DATABASE_URL, echo=True)

    async with engine.begin() as conn:
        # Check if column exists
        result = await conn.execute(text("""
            SELECT column_name
            FROM information_schema.columns
            WHERE table_name = 'orders' AND column_name = 'user_id'
        """))
        column_exists = result.fetchone()

        if column_exists:
            print("Column user_id already exists!")
        else:
            print("Adding user_id column to orders table...")
            await conn.execute(text("ALTER TABLE orders ADD COLUMN user_id INTEGER"))
            await conn.execute(text("CREATE INDEX ix_orders_user_id ON orders (user_id)"))
            print("Column added successfully!")

            # Also add foreign key constraint (optional)
            try:
                await conn.execute(text("ALTER TABLE orders ADD CONSTRAINT fk_orders_user_id FOREIGN KEY (user_id) REFERENCES users (id)"))
                print("Foreign key added!")
            except Exception as e:
                print(f"Foreign key creation skipped: {e}")

    await engine.dispose()

asyncio.run(add_user_id_column())
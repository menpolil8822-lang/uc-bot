#!/usr/bin/env python3
"""
Migration script to add user_id column to orders table.
Run during container startup.
"""
import os
import sys
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import asyncio


async def add_user_id_column():
    db_url = os.environ.get('DATABASE_URL', '')
    if db_url.startswith('postgresql://') and not db_url.startswith('postgresql+asyncpg://'):
        db_url = db_url.replace('postgresql://', 'postgresql+asyncpg://', 1)

    print(f'Connecting to database...')
    engine = create_async_engine(db_url, echo=False)

    try:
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
                await conn.execute(text("ALTER TABLE orders ADD COLUMN user_id BIGINT"))
                await conn.execute(text("CREATE INDEX ix_orders_user_id ON orders (user_id)"))
                print("Column added successfully!")

                # Also change users.id to BIGINT if it's INTEGER
                try:
                    await conn.execute(text("ALTER TABLE users ALTER COLUMN id TYPE BIGINT"))
                    print("Updated users.id to BIGINT")
                except Exception as e:
                    print(f"users.id already BIGINT or error: {e}")

                # Also add foreign key constraint
                try:
                    await conn.execute(text("ALTER TABLE orders ADD CONSTRAINT fk_orders_user_id FOREIGN KEY (user_id) REFERENCES users (id)"))
                    print("Foreign key added!")
                except Exception as e:
                    print(f"Foreign key creation skipped: {e}")
    except Exception as e:
        print(f"Migration error: {e}")
        return False
    finally:
        await engine.dispose()

    return True


if __name__ == "__main__":
    success = asyncio.run(add_user_id_column())
    sys.exit(0 if success else 1)
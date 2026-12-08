#!/usr/bin/env python3
"""
Migration script to add user_id column to orders table.
Run during container startup.
Compatible with SQLite and PostgreSQL.
"""
import os
import sys
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import asyncio


async def add_user_id_column():
    db_url = os.environ.get('DATABASE_URL', 'sqlite+aiosqlite:///./data/uc_bot.db')
    is_sqlite = "sqlite" in db_url

    if db_url.startswith('postgresql://') and not db_url.startswith('postgresql+asyncpg://'):
        db_url = db_url.replace('postgresql://', 'postgresql+asyncpg://', 1)

    print(f'Connecting to database: {db_url}...')
    engine = create_async_engine(db_url, echo=False)

    try:
        async with engine.begin() as conn:
            # 1. Add user_id column to orders table
            if is_sqlite:
                # SQLite: check column existence via PRAGMA
                result = await conn.execute(text("PRAGMA table_info(orders)"))
                columns = [row[1] for row in result.fetchall()]
                if 'user_id' in columns:
                    print("Column user_id already exists!")
                else:
                    print("Adding user_id column to orders table...")
                    await conn.execute(text("ALTER TABLE orders ADD COLUMN user_id BIGINT"))
                    print("Column added successfully!")
            else:
                # PostgreSQL: check column existence via information_schema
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
                    await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_orders_user_id ON orders (user_id)"))
                    print("Column added successfully!")

            # 2. Handle type updates (Postgres only)
            if not is_sqlite:
                # Update users.id to BIGINT if it's INTEGER
                try:
                    result = await conn.execute(text("""
                        SELECT data_type FROM information_schema.columns
                        WHERE table_name = 'users' AND column_name = 'id'
                    """))
                    row = result.fetchone()
                    if row and row[0] == 'integer':
                        print("Updating users.id from INTEGER to BIGINT...")
                        await conn.execute(text("ALTER TABLE users ALTER COLUMN id TYPE BIGINT"))
                        print("Updated users.id to BIGINT")
                except Exception as e:
                    print(f"users.id check/update error: {e}")

                # Update orders.user_id to BIGINT if it's INTEGER
                try:
                    result = await conn.execute(text("""
                        SELECT data_type FROM information_schema.columns
                        WHERE table_name = 'orders' AND column_name = 'user_id'
                    """))
                    row = result.fetchone()
                    if row and row[0] == 'integer':
                        print("Updating orders.user_id from INTEGER to BIGINT...")
                        await conn.execute(text("ALTER TABLE orders ALTER COLUMN user_id TYPE BIGINT"))
                        print("Updated orders.user_id to BIGINT")
                except Exception as e:
                    print(f"orders.user_id check/update error: {e}")

                # Drop foreign key constraint if exists
                try:
                    await conn.execute(text("ALTER TABLE orders DROP CONSTRAINT IF EXISTS fk_orders_user_id"))
                    print("Dropped foreign key constraint fk_orders_user_id")
                except Exception as e:
                    print(f"Foreign key drop skipped: {e}")

    except Exception as e:
        print(f"Migration error: {e}")
        return False
    finally:
        await engine.dispose()

    return True


if __name__ == "__main__":
    success = asyncio.run(add_user_id_column())
    sys.exit(0 if success else 1)
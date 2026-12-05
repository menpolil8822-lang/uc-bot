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

            # Always check and update users.id to BIGINT if it's INTEGER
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
                else:
                    print(f"users.id already BIGINT (type: {row[0] if row else 'unknown'})")
            except Exception as e:
                print(f"users.id check/update error: {e}")

            # Also check orders.user_id type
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
                else:
                    print(f"orders.user_id already BIGINT (type: {row[0] if row else 'unknown'})")
            except Exception as e:
                print(f"orders.user_id check/update error: {e}")

            # Drop foreign key constraint if exists (we don't want FK to allow orders without user record)
            try:
                await conn.execute(text("ALTER TABLE orders DROP CONSTRAINT IF EXISTS fk_orders_user_id"))
                print("Dropped foreign key constraint fk_orders_user_id")
            except Exception as e:
                print(f"Foreign key drop skipped: {e}")

            # Verify the column types are correct
            try:
                result = await conn.execute(text("""
                    SELECT column_name, data_type FROM information_schema.columns
                    WHERE table_name = 'orders' AND column_name = 'user_id'
                """))
                row = result.fetchone()
                print(f"orders.user_id type: {row[1] if row else 'not found'}")

                result = await conn.execute(text("""
                    SELECT column_name, data_type FROM information_schema.columns
                    WHERE table_name = 'users' AND column_name = 'id'
                """))
                row = result.fetchone()
                print(f"users.id type: {row[1] if row else 'not found'}")
            except Exception as e:
                print(f"Type verification error: {e}")
    except Exception as e:
        print(f"Migration error: {e}")
        return False
    finally:
        await engine.dispose()

    return True


if __name__ == "__main__":
    success = asyncio.run(add_user_id_column())
    sys.exit(0 if success else 1)
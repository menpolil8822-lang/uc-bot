#!/usr/bin/env python3
"""
Database migration script to add referrer_id column to users table.
"""
import asyncio
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from sqlalchemy import text
from backend.database import init_db, async_session_maker, engine


async def run_migration():
    await init_db()

    is_sqlite = "sqlite" in str(engine.url)

    async with async_session_maker() as session:
        if is_sqlite:
            async def column_exists(table, column):
                result = await session.execute(text(f"PRAGMA table_info({table})"))
                return column in [row[1] for row in result.fetchall()]

            if not await column_exists('users', 'referrer_id'):
                await session.execute(text("ALTER TABLE users ADD COLUMN referrer_id BIGINT"))
                print("  + users.referrer_id")
        else:
            async def column_exists(table, column):
                result = await session.execute(text(
                    "SELECT 1 FROM information_schema.columns WHERE table_name = :t AND column_name = :c"
                ), {"t": table, "c": column})
                return result.first() is not None

            if not await column_exists('users', 'referrer_id'):
                await session.execute(text("ALTER TABLE users ADD COLUMN referrer_id BIGINT"))
                print("  + users.referrer_id")

        await session.commit()
        print('Migration completed successfully')


if __name__ == '__main__':
    asyncio.run(run_migration())
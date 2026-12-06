#!/usr/bin/env python3
"""
Migration to change items_json column from JSON to JSONB in PostgreSQL.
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

    if is_sqlite:
        print("SQLite doesn't need JSONB migration")
        return

    async with async_session_maker() as session:
        # Check current column type
        result = await session.execute(text(
            "SELECT data_type FROM information_schema.columns WHERE table_name = 'orders' AND column_name = 'items_json'"
        ))
        row = result.first()
        if row and row[0] != 'jsonb':
            print(f"Changing items_json from {row[0]} to jsonb...")
            await session.execute(text("ALTER TABLE orders ALTER COLUMN items_json TYPE JSONB USING items_json::jsonb"))
            await session.commit()
            print("Migration completed successfully")
        else:
            print(f"Column already JSONB or doesn't exist: {row}")

if __name__ == '__main__':
    asyncio.run(run_migration())
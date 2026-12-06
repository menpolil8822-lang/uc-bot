#!/usr/bin/env python3
"""
Database migration script for UC Bot.
Adds new columns for Midasbuy cost/profit tracking and cart support.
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

            columns_to_add = {
                'orders': [
                    ('items_json', 'JSONB'),
                    ('cost_amount', 'NUMERIC(10,2)'),
                    ('profit_amount', 'NUMERIC(10,2)'),
                    ('midasbuy_status', "VARCHAR(20) DEFAULT 'queued'"),
                    ('midasbuy_order_id', 'VARCHAR(100)'),
                    ('midasbuy_notes', 'TEXT'),
                ],
                'products': [
                    ('cost_uah', 'NUMERIC(10,2)'),
                    ('profit_uah', 'NUMERIC(10,2)'),
                    ('midasbuy_product_id', 'VARCHAR(100)'),
                    ('midasbuy_url', 'TEXT'),
                ],
            }

            for table, columns in columns_to_add.items():
                for col, type_def in columns:
                    if not await column_exists(table, col):
                        await session.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {type_def}"))
                        print(f"  + {table}.{col}")
        else:
            async def column_exists(table, column):
                result = await session.execute(text(
                    "SELECT 1 FROM information_schema.columns WHERE table_name = :t AND column_name = :c"
                ), {"t": table, "c": column})
                return result.first() is not None

            columns_to_add = {
                'orders': [
                    ('items_json', 'JSONB'),
                    ('cost_amount', 'NUMERIC(10,2)'),
                    ('profit_amount', 'NUMERIC(10,2)'),
                    ('midasbuy_status', "VARCHAR(20) DEFAULT 'queued'"),
                    ('midasbuy_order_id', 'VARCHAR(100)'),
                    ('midasbuy_notes', 'TEXT'),
                ],
                'products': [
                    ('cost_uah', 'NUMERIC(10,2)'),
                    ('profit_uah', 'NUMERIC(10,2)'),
                    ('midasbuy_product_id', 'VARCHAR(100)'),
                    ('midasbuy_url', 'TEXT'),
                ],
            }

            for table, columns in columns_to_add.items():
                for col, type_def in columns:
                    if not await column_exists(table, col):
                        await session.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {type_def}"))
                        print(f"  + {table}.{col}")

        await session.commit()
        print('Migration completed successfully')

if __name__ == '__main__':
    asyncio.run(run_migration())
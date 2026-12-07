FROM python:3.12-slim

ARG CACHE_BUST=5

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p data

EXPOSE 8000

ENV START_CMD="uvicorn backend.main:app --host 0.0.0.0 --port 8000"
ENV RUN_SEED="true"
CMD ["sh", "-c", "python scripts/migrate_add_user_id.py && python scripts/migrate.py && python scripts/migrate_items_json.py && python scripts/migrate_add_referrer.py && if [ \"$RUN_SEED\" = \"true\" ]; then python scripts/force_seed.py; fi && python scripts/update_products.py && exec $START_CMD"]
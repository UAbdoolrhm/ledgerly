#!/bin/sh
# Apply pending migrations, then start the API server.
set -e

echo "Running database migrations..."
alembic upgrade head

echo "Starting uvicorn on 0.0.0.0:8000..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000

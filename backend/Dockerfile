# Ledgerly backend — production image.
# Build from the repository root:  docker build -f backend/Dockerfile -t ledgerly-backend .
# Or from backend/:                 docker build -t ledgerly-backend .

FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# System deps: psycopg needs no extra libs in binary mode; curl for healthchecks.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

# --- Dependencies (cached layer) ---
COPY requirements.txt ./
RUN pip install -r requirements.txt

# --- Application ---
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app

# Non-root user
RUN useradd --create-home --uid 10001 ledgerly \
    && chown -R ledgerly:ledgerly /app
USER ledgerly

EXPOSE 8000

# Run migrations on start, then serve. For orchestrated deployments prefer
# running `alembic upgrade head` as a separate release step.
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
ENTRYPOINT ["/app/docker-entrypoint.sh"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

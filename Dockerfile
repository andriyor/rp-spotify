FROM node:24-alpine AS frontend
# Same version as "packageManager" in frontend/package.json.
RUN npm install -g pnpm@12.11.2
WORKDIR /app
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/main.py backend/game.py backend/music.py backend/lyrics.py backend/genres.py backend/cache.py ./
COPY --from=frontend /app/dist ./static
ENV PATH="/app/.venv/bin:$PATH" TOKEN_PATH=/data/.spotify_token CACHE_PATH=/data/cache.db
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

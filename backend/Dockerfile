FROM python:3.13-slim-trixie AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.12.5 /uv /usr/local/bin/uv
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libstdc++6 ca-certificates \
    && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 1000 trial
WORKDIR /srv/backend
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-cache --no-install-project
ENV PATH="/srv/backend/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1
COPY app ./app
COPY alembic.ini ./
COPY migrations ./migrations
RUN mkdir /srv/.local && chown trial /srv/.local
USER trial
RUN python -c "import llama_cpp, onnxruntime, app.staging"
EXPOSE 7860
CMD ["uvicorn", "app.staging:create_app", "--factory", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]

FROM runtime AS inference
RUN python -c "from app.ai.chunking import encoder; encoder()" \
    && python -m app.ai.embeddings && python -m app.ai.rag

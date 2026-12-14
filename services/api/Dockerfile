FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml alembic.ini ./
COPY migrations ./migrations
COPY voiceflow ./voiceflow
RUN pip install --no-cache-dir . && useradd --no-create-home --uid 10001 api
USER api
EXPOSE 8000
CMD ["uvicorn", "voiceflow.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-server-header", "--no-access-log", "--limit-concurrency", "64"]

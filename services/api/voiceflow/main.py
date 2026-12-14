from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from . import admin, auth, billing, dictation, notes, personal
from .config import settings
from .db import engine
from .metrics import scrape_metrics, timed_request
from .providers import Pipeline


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(45, connect=8), trust_env=False, limits=httpx.Limits(max_connections=16)
    ) as client:
        app.state.pipeline = Pipeline(client)
        yield


app = FastAPI(title="VoiceFlow AI", version="0.1.0", lifespan=lifespan)
app.middleware("http")(timed_request)
app.add_api_route("/metrics", scrape_metrics, include_in_schema=False)
for group in (auth.router, dictation.router, personal.router, billing.router, admin.router, notes.router):
    app.include_router(group, prefix="/api/v1")


@app.middleware("http")
async def request_policy(request: Request, call_next):
    versioned = request.url.path.startswith("/api/v1/")
    if versioned and request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        native_path = request.url.path.startswith("/api/v1/auth/native/")
        web_request = origin == settings().app_origin and not native_path
        native_request = (
            origin is None
            and not request.headers.get("cookie")
            and (native_path or request.headers.get("authorization", "").lower().startswith("bearer "))
        )
        signed_webhook = request.url.path == "/api/v1/webhooks/stripe"
        if not (web_request or native_request or signed_webhook):
            return JSONResponse({"detail": "This request must come from the app origin."}, status_code=403)
        raw_length = request.headers.get("content-length", "0")
        upload = request.url.path in {"/api/v1/dictation/upload", "/api/v1/ai/transcribe"}
        limit = settings().max_upload_bytes + 64 * 1024 if upload else 160 * 1024
        if not raw_length.isdecimal() or int(raw_length) > limit:
            return JSONResponse({"detail": "Request exceeds the size limit."}, status_code=413)
    response = await call_next(request)
    if versioned:
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/ready")
def ready():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1 FROM users LIMIT 1"))
    except SQLAlchemyError:
        return JSONResponse({"status": "database unavailable"}, status_code=503)
    return {"status": "ok"}

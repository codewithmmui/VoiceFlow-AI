import io
import math
import struct
import wave

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from voiceflow import db, main
from voiceflow.config import settings
from voiceflow.formatting import Formatted
from voiceflow.providers import Speech


class ControlledProvider:
    ready = True

    async def speech(self, audio, language):
        with wave.open(io.BytesIO(audio)) as input_audio:
            assert input_audio.getframerate() == 16000
            assert input_audio.getnchannels() == 1
        return Speech("Kuber net ease uses port 443.", "test", "fixture", language)

    async def format(self, text, style, intensity, instructions=""):
        return Formatted(text, "local")


@pytest.fixture
def client(monkeypatch, tmp_path):
    if settings().database_url.startswith("sqlite"):
        monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'integration.db'}")
    settings.cache_clear()
    database = db.make_engine(settings().database_url)
    monkeypatch.setattr(db, "engine", database)
    monkeypatch.setattr(main, "engine", database)
    command.upgrade(Config("alembic.ini"), "head")
    with TestClient(main.app, headers={"Origin": settings().app_origin}) as test:
        main.app.state.pipeline = ControlledProvider()
        yield test
    command.downgrade(Config("alembic.ini"), "base")
    database.dispose()
    settings.cache_clear()


def register(client, email="alex@example.com"):
    return client.post(
        "/api/v1/auth/register", json={"name": "Alex", "email": email, "password": "a-test-password"}
    )


def recording():
    audio = io.BytesIO()
    with wave.open(audio, "wb") as sound:
        sound.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
        sound.writeframes(
            b"".join(struct.pack("<h", round(math.sin(index / 8) * 3000)) for index in range(8000))
        )
    return audio.getvalue()


def post_audio(client, data):
    return client.post(
        "/api/v1/dictation/upload", files={"audio": ("voice.wav", data, "audio/wav")}, data={"language": "en"}
    )


def test_sessions_and_origin_protection(client):
    assert register(client).status_code == 201
    old = client.cookies["vf_refresh"]
    assert client.get("/api/v1/auth/me").status_code == 200
    assert client.post("/api/v1/auth/refresh").status_code == 200
    rotated = client.cookies["vf_refresh"]
    assert rotated != old
    client.cookies.set("vf_refresh", old, domain="testserver.local", path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh").status_code == 401
    assert (
        client.patch(
            "/api/v1/settings", headers={"Origin": "https://elsewhere.example"}, json={"save_history": True}
        ).status_code
        == 403
    )
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get("/api/v1/auth/me").status_code == 401


def test_processing_retention_and_account_isolation(client):
    assert register(client).status_code == 201
    assert post_audio(client, b"invalid media").status_code == 422
    term = client.post(
        "/api/v1/dictionary", json={"trigger": "Kuber net ease", "replacement": "Kubernetes"}
    ).json()
    assert post_audio(client, recording()).json()["id"] is None
    assert client.get("/api/v1/dictation/history").json() == []
    assert client.patch("/api/v1/settings", json={"save_history": True}).status_code == 200
    result = post_audio(client, recording())
    assert result.status_code == 200, result.text
    transcript = result.json()
    assert transcript["raw"] == "Kuber net ease uses port 443."
    assert transcript["formatted"] == "Kubernetes uses port 443."
    assert client.get("/api/v1/usage").json()["words"] == 8
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert register(client, "another@example.com").status_code == 201
    assert client.delete(f"/api/v1/dictation/{transcript['id']}").status_code == 404
    assert client.delete(f"/api/v1/dictionary/{term['id']}").status_code == 404
    assert client.get("/api/v1/settings/export").json()["transcriptions"] == []


def test_account_delete_cascades(client):
    assert register(client).status_code == 201
    assert (
        client.post(
            "/api/v1/snippets", json={"trigger": "signature", "replacement": "Regards, Alex"}
        ).status_code
        == 201
    )
    assert (
        client.request("DELETE", "/api/v1/auth/account", json={"password": "a-test-password"}).status_code
        == 204
    )
    assert register(client).status_code == 201
    assert client.get("/api/v1/snippets").json() == []


def test_native_session_and_admin_isolation(client):
    from fastapi.testclient import TestClient

    assert register(client).status_code == 201
    assert client.get("/api/v1/admin/overview").status_code == 403
    with TestClient(main.app) as native:
        credentials = {"email": "alex@example.com", "password": "a-test-password"}
        tokens = native.post("/api/v1/auth/native/login", json=credentials)
        assert tokens.status_code == 200
        access = tokens.json()["access_token"]
        refresh = tokens.json()["refresh_token"]
        assert native.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"}).status_code == 200
        assert (
            native.patch(
                "/api/v1/settings", headers={"Authorization": f"Bearer {access}"}, json={"save_history": True}
            ).status_code
            == 200
        )
        assert client.get("/api/v1/settings").json()["save_history"]
        assert native.post("/api/v1/auth/native/refresh", json={"refresh_token": refresh}).status_code == 200
        assert native.post("/api/v1/auth/native/refresh", json={"refresh_token": refresh}).status_code == 401


def test_scratchpad_is_private_and_exportable(client):
    assert register(client).status_code == 201
    note = client.post(
        "/api/v1/notes", json={"title": "Ideas", "body": "Review before sharing.", "tag": "Private"}
    )
    assert note.status_code == 201
    note_id = note.json()["id"]
    assert client.get("/api/v1/notes?q=review").json()[0]["id"] == note_id
    assert client.get("/api/v1/settings/export").json()["notes"][0]["body"] == "Review before sharing."
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert register(client, "other@example.com").status_code == 201
    assert client.get("/api/v1/notes").json() == []
    assert client.delete(f"/api/v1/notes/{note_id}").status_code == 404


def test_stripe_webhook_is_signed_idempotent_and_updates_quota(client, monkeypatch):
    import hashlib
    import hmac
    import json
    from datetime import timedelta

    from pydantic import SecretStr
    from sqlalchemy.orm import Session

    from voiceflow import billing
    from voiceflow.models import Subscription, now

    account = register(client).json()
    from uuid import UUID

    with Session(db.engine) as database:
        database.add(Subscription(user_id=UUID(account["id"]), stripe_customer="cus_testabc"))
        database.commit()
    config = settings()
    monkeypatch.setattr(config, "stripe_secret_key", SecretStr("sk_test_fixture"))
    monkeypatch.setattr(config, "stripe_webhook_secret", SecretStr("whsec_fixture"))
    monkeypatch.setattr(config, "stripe_price_monthly", "price_abcdefgh")
    calls = []

    def canonical(_method, path, **kwargs):
        assert path == "subscriptions"
        assert kwargs["params"]["customer"] == "cus_testabc"
        calls.append(path)
        return {
            "data": [
                {
                    "status": "active",
                    "items": {
                        "data": [
                            {
                                "price": {"id": "price_abcdefgh"},
                                "current_period_end": int((now() + timedelta(days=7)).timestamp()),
                            }
                        ]
                    },
                }
            ],
            "has_more": False,
        }

    monkeypatch.setattr(billing, "stripe", canonical)
    body = json.dumps(
        {
            "id": "evt_fixture1",
            "type": "customer.subscription.updated",
            "livemode": False,
            "data": {"object": {"customer": "cus_testabc"}},
        }
    ).encode()
    route = "/api/v1/webhooks/stripe"
    assert client.post(route, content=body, headers={"Stripe-Signature": "invalid"}).status_code == 400
    stamp = int(now().timestamp())
    signature = hmac.new(b"whsec_fixture", str(stamp).encode() + b"." + body, hashlib.sha256).hexdigest()
    for _ in range(2):
        assert (
            client.post(
                route, content=body, headers={"Stripe-Signature": f"t={stamp},v1={signature}"}
            ).status_code
            == 200
        )
    assert len(calls) == 1
    assert client.get("/api/v1/subscriptions/status").json()["plan"] == "pro"
    assert client.get("/api/v1/usage").json()["daily_limit_seconds"] == config.stripe_pro_daily_audio_seconds

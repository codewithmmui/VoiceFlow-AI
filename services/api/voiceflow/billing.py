import json
import re
from datetime import datetime, timezone
from typing import Literal
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from .auth import Actor, DB
from .config import settings
from .models import PaymentEvent, Subscription, User, now
from .payment_signature import valid_stripe_signature

router = APIRouter(tags=["billing"])
EVENT_TYPES = {
    "checkout.session.completed",
    "checkout.session.expired",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "invoice.paid",
    "invoice.payment_failed",
}


class CheckoutInput(BaseModel):
    interval: Literal["monthly", "annual"]


def prices() -> dict[str, str]:
    config = settings()
    return {
        interval: price
        for interval, price in {
            "monthly": config.stripe_price_monthly,
            "annual": config.stripe_price_annual,
        }.items()
        if re.fullmatch(r"price_[A-Za-z0-9]+", price)
    }


def sandbox_ready() -> bool:
    config = settings()
    return (
        config.stripe_secret_key.get_secret_value().startswith("sk_test_")
        and config.stripe_webhook_secret.get_secret_value().startswith("whsec_")
        and bool(prices())
    )


def eligible(row: Subscription | None) -> bool:
    if not row or row.state not in {"active", "trialing"} or row.price_id not in prices().values():
        return False
    return bool(row.period_end and row.period_end.replace(tzinfo=timezone.utc) > now())


def allowance(db, user_id) -> int:
    config = settings()
    return (
        config.stripe_pro_daily_audio_seconds
        if sandbox_ready() and eligible(db.get(Subscription, user_id))
        else config.maximum_daily_audio_seconds
    )


def stripe(method: str, path: str, key: str | None = None, **params):
    if not sandbox_ready():
        raise HTTPException(503, "Stripe sandbox checkout needs operator configuration.")
    headers = {"Stripe-Version": settings().stripe_api_version}
    if key:
        headers["Idempotency-Key"] = key
    try:
        with httpx.Client(
            timeout=httpx.Timeout(12, connect=4),
            trust_env=False,
            auth=(settings().stripe_secret_key.get_secret_value(), ""),
        ) as client:
            response = client.request(method, f"https://api.stripe.com/v1/{path}", headers=headers, **params)
            response.raise_for_status()
            value = response.json()
        if not isinstance(value, dict) or value.get("livemode") is True:
            raise ValueError
        return value
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Stripe sandbox could not complete the request.") from None


def identifier(data, field: str, prefix: str) -> str:
    value = data.get(field, "")
    if not isinstance(value, str) or not re.fullmatch(re.escape(prefix) + r"[A-Za-z0-9_]{1,150}", value):
        raise HTTPException(502, "Stripe returned an invalid identifier.")
    return value


def hosted_url(data, host: str) -> str:
    url = data.get("url")
    if isinstance(url, str):
        parsed = urlparse(url)
        if parsed.scheme == "https" and parsed.netloc == host:
            return url
    raise HTTPException(502, "Stripe returned an invalid hosted URL.")


def locked_customer(db, user) -> Subscription:
    # One account lock covers both initial customer creation and Checkout session creation.
    db.execute(update(User).where(User.id == user.id).values(id=User.id))
    row = db.get(Subscription, user.id)
    if row:
        return row
    customer = stripe(
        "POST",
        "customers",
        key=f"voiceflow-customer-{user.id}",
        data={
            "email": user.email,
            "metadata[voiceflow_account]": str(user.id),
        },
    )
    row = Subscription(user_id=user.id, stripe_customer=identifier(customer, "id", "cus_"))
    db.add(row)
    db.flush()
    return row


@router.get("/subscriptions/plans")
def subscription_plans():
    return {"sandbox": sandbox_ready(), "intervals": list(prices()) if sandbox_ready() else []}


@router.get("/subscriptions/status")
def subscription_status(user: Actor, db: DB):
    row = db.get(Subscription, user.id)
    return {
        "sandbox": sandbox_ready(),
        "state": row.state if row else "free",
        "plan": "pro" if sandbox_ready() and eligible(row) else "free",
        "daily_audio_seconds": allowance(db, user.id),
        "has_billing_account": row is not None,
    }


@router.post("/subscriptions/checkout")
def checkout(data: CheckoutInput, user: Actor, db: DB):
    price = prices().get(data.interval)
    if not sandbox_ready() or not price:
        raise HTTPException(503, "This billing interval is unavailable in the Stripe sandbox.")
    row = locked_customer(db, user)
    if eligible(row) or row.state in {"past_due", "unpaid", "incomplete", "paused"}:
        raise HTTPException(409, "Manage the existing subscription in the billing portal.")
    if row.checkout_id:
        existing = stripe("GET", f"checkout/sessions/{identifier({'id': row.checkout_id}, 'id', 'cs_test_')}")
        if existing.get("status") == "open":
            db.commit()
            return {"url": hosted_url(existing, "checkout.stripe.com")}
        if existing.get("status") == "complete" and not row.price_id:
            raise HTTPException(409, "Checkout completed. Wait for Stripe to confirm your subscription.")
    origin = settings().app_origin
    result = stripe(
        "POST",
        "checkout/sessions",
        key=f"voiceflow-checkout-{user.id}-{price}-{int(now().timestamp()) // 1800}",
        data={
            "mode": "subscription",
            "customer": row.stripe_customer,
            "line_items[0][price]": price,
            "line_items[0][quantity]": "1",
            "client_reference_id": str(user.id),
            "allow_promotion_codes": "true",
            "success_url": f"{origin}/studio?view=subscription",
            "cancel_url": f"{origin}/studio?view=subscription",
        },
    )
    row.checkout_id = identifier(result, "id", "cs_test_")
    url = hosted_url(result, "checkout.stripe.com")
    db.commit()
    return {"url": url}


@router.post("/subscriptions/portal")
@router.post("/subscriptions/cancel")
def portal(user: Actor, db: DB):
    row = db.get(Subscription, user.id)
    if not row:
        raise HTTPException(404, "This account has no Stripe billing profile.")
    result = stripe(
        "POST",
        "billing_portal/sessions",
        data={
            "customer": row.stripe_customer,
            "return_url": f"{settings().app_origin}/studio?view=subscription",
        },
    )
    return {"url": hosted_url(result, "billing.stripe.com")}


def apply_event(db, event_id: str, kind: str, customer: str, provider_session: str = ""):
    row = db.scalar(select(Subscription).where(Subscription.stripe_customer == customer).with_for_update())
    if not row or db.get(PaymentEvent, event_id):
        return
    canonical = stripe("GET", "subscriptions", params={"customer": customer, "status": "all", "limit": 100})
    entries = canonical.get("data")
    if not isinstance(entries, list) or canonical.get("has_more"):
        raise HTTPException(502, "Could not reconcile Stripe subscriptions.")
    choices = []
    for subscription in entries:
        for item in subscription.get("items", {}).get("data", []):
            price_id = item.get("price", {}).get("id")
            end = item.get("current_period_end")
            if price_id not in prices().values() or not isinstance(end, int) or not 0 < end < 4102444800:
                continue
            state = str(subscription.get("status", "free"))[:32]
            choices.append((state in {"active", "trialing"}, end, state, price_id))
    if choices:
        _, end, row.state, row.price_id = max(choices)
        row.period_end = datetime.fromtimestamp(end, timezone.utc)
    else:
        row.state, row.price_id, row.period_end = "free", None, None
    if kind == "checkout.session.expired" and row.checkout_id == provider_session:
        row.checkout_id = None
    db.add(PaymentEvent(event_id=event_id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.get(PaymentEvent, event_id) is None:
            raise


@router.post("/webhooks/stripe")
async def webhook(request: Request, db: DB):
    if not sandbox_ready():
        raise HTTPException(503, "Stripe sandbox is unavailable.")
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    if len(payload) > 160 * 1024 or not valid_stripe_signature(
        payload, signature, settings().stripe_webhook_secret.get_secret_value()
    ):
        raise HTTPException(400, "Invalid payment signature.")
    try:
        event = json.loads(payload)
        if event["livemode"] is not False:
            raise ValueError
        event_id, kind = event["id"], event["type"]
        if not isinstance(event_id, str) or not re.fullmatch(r"evt_[A-Za-z0-9]{1,150}", event_id):
            raise ValueError
        if kind not in EVENT_TYPES:
            return {"received": True}
        resource = event["data"]["object"]
        customer = resource["customer"]
        if not isinstance(customer, str) or not re.fullmatch(r"cus_[A-Za-z0-9]{1,110}", customer):
            raise ValueError
    except (TypeError, KeyError, ValueError):
        raise HTTPException(400, "Invalid Stripe event.") from None
    await run_in_threadpool(apply_event, db, event_id, kind, customer, resource.get("id", ""))
    return {"received": True}


@router.get("/billing/invoices")
def invoices(user: Actor, db: DB):
    row = db.get(Subscription, user.id)
    if not sandbox_ready() or not row:
        return []
    result = stripe("GET", "invoices", params={"customer": row.stripe_customer, "limit": 20})
    return [
        {
            "id": invoice["id"],
            "created": invoice["created"],
            "amount_paid": invoice["amount_paid"],
            "currency": invoice["currency"],
            "status": invoice["status"],
        }
        for invoice in result.get("data", [])
        if invoice.get("customer") == row.stripe_customer
    ]

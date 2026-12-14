import hashlib
import hmac
import time


def valid_stripe_signature(body: bytes, signature: str, secret: str, now: int | None = None) -> bool:
    if not secret or len(signature) > 2048:
        return False
    fields = [part.split("=", 1) for part in signature.split(",") if "=" in part]
    timestamps = [value for key, value in fields if key == "t"]
    if len(timestamps) != 1 or not timestamps[0].isascii() or not timestamps[0].isdecimal():
        return False
    stamp = timestamps[0]
    current = int(time.time()) if now is None else now
    if abs(current - int(stamp)) > 300:
        return False
    expected = hmac.new(secret.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()
    return any(
        len(value) == 64 and value.isascii() and hmac.compare_digest(expected, value)
        for key, value in fields
        if key == "v1"
    )

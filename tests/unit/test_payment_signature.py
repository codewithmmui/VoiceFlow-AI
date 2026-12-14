import hashlib
import hmac
from unittest import TestCase

from voiceflow.payment_signature import valid_stripe_signature


class PaymentSignatureTests(TestCase):
    def test_signature_covers_body_and_has_bounded_lifetime(self):
        body = b'{"type":"customer.subscription.updated"}'
        secret = "test-webhook-secret"
        digest = hmac.new(secret.encode(), b"1000." + body, hashlib.sha256).hexdigest()
        signature = f"t=1000,v1={'0' * 64},v1={digest}"
        self.assertTrue(valid_stripe_signature(body, signature, secret, 1010))
        self.assertFalse(valid_stripe_signature(body + b" ", signature, secret, 1010))
        self.assertFalse(valid_stripe_signature(body, signature, secret, 1301))
        self.assertFalse(valid_stripe_signature(body, signature, secret, 699))
        self.assertFalse(valid_stripe_signature(body, "t=1000," + signature, secret, 1010))

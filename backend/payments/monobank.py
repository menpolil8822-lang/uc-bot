import hmac
import hashlib
import json
from typing import Optional
import httpx
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class MonobankProvider(PaymentProviderBase):
    """Monobank Acquiring payment provider for UAH payments in Ukraine.

    Documentation: https://api.monobank.ua/docs/acquiring.html
    Required credentials: API_TOKEN, WEBHOOK_SECRET
    """

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.monobank.ua"

    def _validate_config(self) -> None:
        if not self.config.get("api_token"):
            raise PaymentProviderNotConfigured(PaymentProvider.MONOBANK)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.MONOBANK

    def _get_headers(self) -> dict:
        return {
            "X-Token": self.config["api_token"],
            "Content-Type": "application/json",
        }

    def _verify_signature(self, payload: str, signature: str) -> bool:
        """Verify Monobank webhook signature.

        Monobank sends base64-encoded signature in X-Sign header.
        The signature is HMAC-SHA256 of the raw body with the webhook secret as key.
        """
        try:
            # Decode the base64 signature
            expected_signature = signature
            # Compute expected signature
            computed = hmac.new(
                self.config["webhook_secret"].encode(),
                payload.encode(),
                hashlib.sha256
            ).digest()
            computed_b64 = __import__('base64').b64encode(computed).decode()
            return hmac.compare_digest(expected_signature, computed_b64)
        except Exception:
            return False

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create Monobank invoice."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            # Monobank expects amount in minor units (kopecks for UAH)
            amount_minor = int(round(amount * 100))

            payload = {
                "amount": amount_minor,
                "ccy": 980,  # UAH
                "order_id": f"order_{order_id}",
                "description": description,
                "redirectUrl": return_url,
                "webHookUrl": webhook_url,
                "validity": 86400,  # 24 hours
            }

            if metadata:
                payload["merchantPaymInfo"] = metadata

            response = await client.post(
                f"{self.base_url}/api/merchant/invoice/create",
                headers=self._get_headers(),
                json=payload
            )
            response.raise_for_status()
            data = response.json()

            return PaymentResult(
                payment_url=data.get("pageUrl", ""),
                payment_id=data.get("invoiceId", "") or f"order_{order_id}",
                provider=PaymentProvider.MONOBANK,
            )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify Monobank callback."""
        # Monobank sends signature in 'X-Sign' header (base64 encoded)
        signature = headers.get("x-sign") or headers.get("X-Sign")

        if not signature:
            return WebhookVerificationResult(
                is_valid=False,
                error="Missing X-Sign header"
            )

        # Payload is the raw request body
        payload_str = json.dumps(payload, separators=(",", ":"), sort_keys=True)

        if not self._verify_signature(payload_str, signature):
            return WebhookVerificationResult(
                is_valid=False,
                error="Invalid HMAC signature"
            )

        # Monobank webhook structure:
        # {
        #   "invoiceId": "p2_xxx",
        #   "status": "created|processing|hold|settled|declined|expired|reversed",
        #   "amount": 4200,  # in minor units
        #   "currency": 980,
        #   "orderId": "order_123",
        #   ...
        # }
        order_id_str = payload.get("orderId", "") or payload.get("order_id", "")
        payment_id = payload.get("invoiceId")
        status = payload.get("status")

        # Parse order_id from "order_{id}"
        order_id = None
        if order_id_str.startswith("order_"):
            try:
                order_id = int(order_id_str.replace("order_", ""))
            except ValueError:
                pass

        # Map Monobank status to our status
        status_map = {
            "created": "pending",
            "processing": "pending",
            "hold": "pending",
            "settled": "paid",
            "declined": "failed",
            "expired": "failed",
            "reversed": "failed",
        }
        mapped_status = status_map.get(status, "pending")

        return WebhookVerificationResult(
            is_valid=True,
            order_id=order_id,
            payment_id=str(payment_id) if payment_id else None,
            status=mapped_status,
            raw_data=payload
        )
import hmac
import hashlib
import json
from typing import Optional
import httpx
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class CryptoCloudProvider(PaymentProviderBase):
    """CryptoCloud payment provider for USDT payments.

    Documentation: https://docs.cryptocloud.plus/en/api-reference-v2/create-invoice
    Required credentials: API_KEY, SHOP_ID, WEBHOOK_SECRET
    """

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.trybit.com/v2"

    def _validate_config(self) -> None:
        if not self.config.get("api_key") or not self.config.get("shop_id"):
            raise PaymentProviderNotConfigured(PaymentProvider.CRYPTOCLOUD)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.CRYPTOCLOUD

    def _get_headers(self) -> dict:
        return {
            "Authorization": f"Token {self.config['api_key']}",
            "Content-Type": "application/json",
        }

    def _verify_signature(self, payload: str, signature: str) -> bool:
        """Verify HMAC-SHA256 signature from CryptoCloud webhook."""
        expected = hmac.new(
            self.config["webhook_secret"].encode(),
            payload.encode(),
            hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, signature)

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create CryptoCloud invoice."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            # CryptoCloud expects amount in USD
            # We need to convert from UAH using the current rate
            from backend.config import settings
            amount_usd = round(amount / settings.USD_TO_UAH_RATE, 2)

            payload = {
                "shop_id": self.config["shop_id"],
                "amount": amount_usd,
                "currency": "USD",
                "order_id": f"order_{order_id}",
                "description": description,
                "callback_url": webhook_url,
                "success_url": return_url,
                "fail_url": return_url,
            }

            if metadata:
                payload["metadata"] = json.dumps(metadata)

            response = await client.post(
                f"{self.base_url}/invoice/create",
                headers=self._get_headers(),
                json=payload
            )
            response.raise_for_status()
            data = response.json()

            return PaymentResult(
                payment_url=data.get("link", ""),
                payment_id=data.get("uuid", "") or f"order_{order_id}",
                provider=PaymentProvider.CRYPTOCLOUD,
            )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify CryptoCloud callback."""
        # CryptoCloud sends signature in 'X-Signature' header
        signature = headers.get("x-signature") or headers.get("X-Signature")

        if not signature:
            return WebhookVerificationResult(
                is_valid=False,
                error="Missing X-Signature header"
            )

        # Payload is the raw request body
        payload_str = json.dumps(payload, separators=(",", ":"), sort_keys=True)

        if not self._verify_signature(payload_str, signature):
            return WebhookVerificationResult(
                is_valid=False,
                error="Invalid HMAC signature"
            )

        # Extract order info
        # CryptoCloud webhook structure:
        # {
        #   "uuid": "invoice_uuid",
        #   "shop_id": "shop_id",
        #   "order_id": "order_123",
        #   "status": "paid|failed|expired",
        #   "amount": 10.00,
        #   "currency": "USD",
        #   ...
        # }
        order_id_str = payload.get("order_id", "")
        payment_id = payload.get("uuid") or payload.get("id")
        status = payload.get("status")

        # Parse order_id from "order_{id}"
        order_id = None
        if order_id_str.startswith("order_"):
            try:
                order_id = int(order_id_str.replace("order_", ""))
            except ValueError:
                pass

        # Map CryptoCloud status to our status
        status_map = {
            "paid": "paid",
            "confirmed": "paid",
            "pending": "pending",
            "failed": "failed",
            "expired": "failed",
            "cancelled": "failed",
        }
        mapped_status = status_map.get(status, "pending")

        return WebhookVerificationResult(
            is_valid=True,
            order_id=order_id,
            payment_id=str(payment_id) if payment_id else None,
            status=mapped_status,
            raw_data=payload
        )
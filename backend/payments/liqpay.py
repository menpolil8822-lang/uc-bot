import base64
import hashlib
import json
import hmac
from typing import Optional
import httpx
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class LiqPayProvider(PaymentProviderBase):
    """LiqPay payment provider implementation for card payments in Ukraine."""

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://www.liqpay.ua/api" if not self.config.get("sandbox", True) else "https://www.liqpay.ua/api"
        # For sandbox, use the same URL but with sandbox keys

    def _validate_config(self) -> None:
        if not self.config.get("public_key") or not self.config.get("private_key"):
            raise PaymentProviderNotConfigured(PaymentProvider.LIQPAY)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.LIQPAY

    def _make_signature(self, data: str) -> str:
        """Create signature for LiqPay request."""
        private_key = self.config["private_key"]
        signature = base64.b64encode(
            hashlib.sha1((private_key + data + private_key).encode()).digest()
        ).decode()
        return signature

    def _verify_signature(self, data: str, signature: str) -> bool:
        """Verify LiqPay callback signature."""
        expected = self._make_signature(data)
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
        """Create LiqPay payment."""
        import time

        public_key = self.config["public_key"]

        # Prepare payment data
        payment_data = {
            "public_key": public_key,
            "version": "3",
            "action": "pay",
            "amount": str(amount),
            "currency": "UAH",
            "description": description,
            "order_id": f"order_{order_id}",
            "result_url": return_url,
            "server_url": webhook_url,
            "language": "uk",
            "sandbox": "1" if self.config.get("sandbox", True) else "0",
        }

        if metadata:
            payment_data["info"] = json.dumps(metadata)

        # Encode data
        data_json = json.dumps(payment_data, separators=(",", ":"))
        data_b64 = base64.b64encode(data_json.encode()).decode()
        signature = self._make_signature(data_b64)

        return PaymentResult(
            payment_url=f"{self.base_url}/3/checkout",
            payment_id=f"order_{order_id}",
            provider=PaymentProvider.LIQPAY,
        )

    def get_payment_form_data(self, order_id: int, amount: float, description: str,
                              return_url: str, webhook_url: str, metadata: Optional[dict] = None) -> dict:
        """Get form data for LiqPay checkout (for frontend rendering)."""
        public_key = self.config["public_key"]

        payment_data = {
            "public_key": public_key,
            "version": "3",
            "action": "pay",
            "amount": str(amount),
            "currency": "UAH",
            "description": description,
            "order_id": f"order_{order_id}",
            "result_url": return_url,
            "server_url": webhook_url,
            "language": "uk",
            "sandbox": "1" if self.config.get("sandbox", True) else "0",
        }

        if metadata:
            payment_data["info"] = json.dumps(metadata)

        data_json = json.dumps(payment_data, separators=(",", ":"))
        data_b64 = base64.b64encode(data_json.encode()).decode()
        signature = self._make_signature(data_b64)

        return {
            "data": data_b64,
            "signature": signature,
            "url": f"{self.base_url}/3/checkout"
        }

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify LiqPay callback."""
        # LiqPay sends data as base64 encoded JSON in 'data' field with 'signature' header
        data_b64 = payload.get("data")
        signature = payload.get("signature") or headers.get("signature")

        if not data_b64 or not signature:
            return WebhookVerificationResult(
                is_valid=False,
                error="Missing data or signature"
            )

        # Verify signature
        if not self._verify_signature(data_b64, signature):
            return WebhookVerificationResult(
                is_valid=False,
                error="Invalid signature"
            )

        # Decode data
        try:
            data_json = base64.b64decode(data_b64).decode()
            data = json.loads(data_json)
        except Exception as e:
            return WebhookVerificationResult(
                is_valid=False,
                error=f"Failed to decode data: {e}"
            )

        # Extract order info
        order_id_str = data.get("order_id", "")
        payment_id = data.get("payment_id")
        status = data.get("status")

        # Parse order_id from "order_{id}"
        order_id = None
        if order_id_str.startswith("order_"):
            try:
                order_id = int(order_id_str.replace("order_", ""))
            except ValueError:
                pass

        # Map LiqPay status to our status
        status_map = {
            "success": "paid",
            "failure": "failed",
            "reversed": "failed",
            "wait_accept": "pending",
            "wait_secure": "pending",
        }
        mapped_status = status_map.get(status, "pending")

        return WebhookVerificationResult(
            is_valid=True,
            order_id=order_id,
            payment_id=payment_id,
            status=mapped_status,
            raw_data=data
        )
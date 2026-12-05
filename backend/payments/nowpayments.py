import hmac
import hashlib
import json
from typing import Optional
import httpx
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class NowPaymentsProvider(PaymentProviderBase):
    """NOWPayments provider for crypto payments (USDT, BTC, etc.)."""

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.nowpayments.io/v1" if not self.config.get("sandbox", True) else "https://api-sandbox.nowpayments.io/v1"

    def _validate_config(self) -> None:
        if not self.config.get("api_key"):
            raise PaymentProviderNotConfigured(PaymentProvider.NOWPAYMENTS)
        if not self.config.get("ipn_secret"):
            raise PaymentProviderNotConfigured(PaymentProvider.NOWPAYMENTS)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.NOWPAYMENTS

    def _get_headers(self) -> dict:
        return {
            "x-api-key": self.config["api_key"],
            "Content-Type": "application/json",
        }

    def _verify_hmac(self, payload: str, signature: str) -> bool:
        """Verify HMAC signature from NOWPayments IPN."""
        expected = hmac.new(
            self.config["ipn_secret"].encode(),
            payload.encode(),
            hashlib.sha512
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
        """Create NOWPayments invoice."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            # First, get available currencies to pick USDT
            # For simplicity, we'll use USDT TRC20 as default
            payload = {
                "price_amount": amount,
                "price_currency": "uah",
                "pay_currency": "usdttrc20",  # USDT TRC20
                "order_id": f"order_{order_id}",
                "order_description": description,
                "ipn_callback_url": webhook_url,
                "success_url": return_url,
                "cancel_url": return_url,
                "is_fixed_rate": True,
            }

            if metadata:
                payload["metadata"] = metadata

            response = await client.post(
                f"{self.base_url}/invoice",
                headers=self._get_headers(),
                json=payload
            )
            response.raise_for_status()
            data = response.json()

            return PaymentResult(
                payment_url=data.get("invoice_url", ""),
                payment_id=data.get("id", ""),
                provider=PaymentProvider.NOWPAYMENTS,
            )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify NOWPayments IPN callback."""
        # NOWPayments sends HMAC in 'x-nowpayments-sig' header
        signature = headers.get("x-nowpayments-sig") or headers.get("X-Nowpayments-Sig")

        if not signature:
            return WebhookVerificationResult(
                is_valid=False,
                error="Missing HMAC signature"
            )

        # Verify HMAC - payload is the raw request body
        payload_str = json.dumps(payload, separators=(",", ":"), sort_keys=True)
        if not self._verify_hmac(payload_str, signature):
            return WebhookVerificationResult(
                is_valid=False,
                error="Invalid HMAC signature"
            )

        # Extract order info
        order_id_str = payload.get("order_id", "")
        payment_id = payload.get("payment_id") or payload.get("id")
        payment_status = payload.get("payment_status")

        # Parse order_id from "order_{id}"
        order_id = None
        if order_id_str.startswith("order_"):
            try:
                order_id = int(order_id_str.replace("order_", ""))
            except ValueError:
                pass

        # Map NOWPayments status to our status
        status_map = {
            "finished": "paid",
            "confirmed": "paid",
            "sending": "pending",
            "partially_paid": "pending",
            "failed": "failed",
            "refunded": "failed",
            "expired": "failed",
        }
        mapped_status = status_map.get(payment_status, "pending")

        return WebhookVerificationResult(
            is_valid=True,
            order_id=order_id,
            payment_id=str(payment_id) if payment_id else None,
            status=mapped_status,
            raw_data=payload
        )

    async def get_estimate(self, amount: float, from_currency: str = "uah", to_currency: str = "usdttrc20") -> dict:
        """Get exchange rate estimate."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(
                f"{self.base_url}/estimate",
                headers=self._get_headers(),
                params={
                    "amount": amount,
                    "currency_from": from_currency,
                    "currency_to": to_currency,
                }
            )
            response.raise_for_status()
            return response.json()
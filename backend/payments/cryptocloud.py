from typing import Optional
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class CryptoCloudProvider(PaymentProviderBase):
    """CryptoCloud provider - STUB: Implement when credentials provided.

    Documentation: https://cryptocloud.plus/docs
    Required credentials: API_KEY, SHOP_ID, WEBHOOK_SECRET
    """

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.cryptocloud.plus"

    def _validate_config(self) -> None:
        if not self.config.get("api_key") or not self.config.get("shop_id"):
            raise PaymentProviderNotConfigured(PaymentProvider.CRYPTOCLOUD)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.CRYPTOCLOUD

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create CryptoCloud invoice - TODO: Implement."""
        # TODO: Implement based on CryptoCloud API documentation
        # Reference: https://cryptocloud.plus/docs
        # Key endpoints:
        # - Create invoice: POST /v1/invoice/create
        # - Headers: Authorization: Bearer <api_key>, Shop-ID: <shop_id>
        # - Webhook for payment status

        raise NotImplementedError(
            "CryptoCloud provider not implemented yet. "
            "Add API_KEY and SHOP_ID to .env and implement create_payment(). "
            "See: https://cryptocloud.plus/docs"
        )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify CryptoCloud callback - TODO: Implement."""
        # TODO: Implement signature verification
        # CryptoCloud sends signature in headers
        raise NotImplementedError(
            "CryptoCloud webhook verification not implemented. "
            "See: https://cryptocloud.plus/docs"
        )
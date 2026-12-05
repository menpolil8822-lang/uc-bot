from typing import Optional
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class FondyProvider(PaymentProviderBase):
    """Fondy provider - STUB: Implement when merchant credentials provided.

    Documentation: https://docs.fondy.eu/
    Required credentials: MERCHANT_ID, SECRET_KEY
    """

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.fondy.eu" if not self.config.get("sandbox", True) else "https://api.fondy.eu"

    def _validate_config(self) -> None:
        if not self.config.get("merchant_id") or not self.config.get("secret_key"):
            raise PaymentProviderNotConfigured(PaymentProvider.FONDY)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.FONDY

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create Fondy payment - TODO: Implement."""
        # TODO: Implement based on Fondy API documentation
        # Reference: https://docs.fondy.eu/docs/api/checkout/
        # Key endpoints:
        # - Checkout: POST /api/checkout
        # - Signature: sha1(merchant_id + order_id + amount + currency + secret_key)

        raise NotImplementedError(
            "Fondy provider not implemented yet. "
            "Add MERCHANT_ID and SECRET_KEY to .env and implement create_payment(). "
            "See: https://docs.fondy.eu/docs/api/checkout/"
        )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify Fondy callback - TODO: Implement."""
        # TODO: Implement signature verification
        # Fondy sends signature in callback
        raise NotImplementedError(
            "Fondy webhook verification not implemented. "
            "See: https://docs.fondy.eu/docs/api/callback/"
        )
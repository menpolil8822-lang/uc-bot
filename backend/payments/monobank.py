from typing import Optional
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class MonobankProvider(PaymentProviderBase):
    """Monobank Acquiring / Monopay provider - STUB: Implement when credentials provided.

    Documentation: https://api.monobank.ua/docs/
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

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create Monobank invoice - TODO: Implement."""
        # TODO: Implement based on Monobank API documentation
        # Reference: https://api.monobank.ua/docs/
        # Key endpoints:
        # - Create invoice: POST /api/merchant/invoice/create
        # - Headers: X-Token: <api_token>
        # - Webhook for payment status

        raise NotImplementedError(
            "Monobank provider not implemented yet. "
            "Add API_TOKEN to .env and implement create_payment(). "
            "See: https://api.monobank.ua/docs/"
        )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify Monobank callback - TODO: Implement."""
        # TODO: Implement signature verification
        # Monobank sends X-Sign header with base64 encoded signature
        raise NotImplementedError(
            "Monobank webhook verification not implemented. "
            "See: https://api.monobank.ua/docs/"
        )
from typing import Optional
from backend.payments import PaymentProviderBase, PaymentResult, WebhookVerificationResult, PaymentProviderNotConfigured
from backend.models import PaymentProvider


class WayForPayProvider(PaymentProviderBase):
    """WayForPay provider - STUB: Implement when merchant credentials provided.

    Documentation: https://wiki.wayforpay.com/
    Required credentials: MERCHANT_ACCOUNT, MERCHANT_SECRET
    """

    def __init__(self, config: dict):
        super().__init__(config)
        self.base_url = "https://api.wayforpay.com" if not self.config.get("sandbox", True) else "https://api.wayforpay.com"

    def _validate_config(self) -> None:
        if not self.config.get("merchant_account") or not self.config.get("merchant_secret"):
            raise PaymentProviderNotConfigured(PaymentProvider.WAYFORPAY)

    @property
    def provider_type(self) -> PaymentProvider:
        return PaymentProvider.WAYFORPAY

    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create WayForPay payment - TODO: Implement."""
        # TODO: Implement based on WayForPay API documentation
        # Reference: https://wiki.wayforpay.com/display/WIKI/Payment+API
        # Key endpoints:
        # - Create invoice: POST /api
        # - Merchant signature required
        # - Callback handling with signature verification

        raise NotImplementedError(
            "WayForPay provider not implemented yet. "
            "Add MERCHANT_ACCOUNT and MERCHANT_SECRET to .env and implement create_payment(). "
            "See: https://wiki.wayforpay.com/display/WIKI/Payment+API"
        )

    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify WayForPay callback - TODO: Implement."""
        # TODO: Implement signature verification
        # WayForPay sends merchantSignature in callback
        raise NotImplementedError(
            "WayForPay webhook verification not implemented. "
            "See: https://wiki.wayforpay.com/display/WIKI/Callback+API"
        )
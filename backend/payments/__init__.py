from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional
from backend.models import PaymentProvider


@dataclass
class PaymentResult:
    payment_url: str
    payment_id: str
    provider: PaymentProvider


@dataclass
class WebhookVerificationResult:
    is_valid: bool
    order_id: Optional[int] = None
    payment_id: Optional[str] = None
    status: Optional[str] = None  # 'paid', 'failed', 'pending', etc.
    raw_data: Optional[dict] = None
    error: Optional[str] = None


class PaymentProviderBase(ABC):
    """Abstract base class for payment providers."""

    def __init__(self, config: dict):
        self.config = config
        self._validate_config()

    @abstractmethod
    def _validate_config(self) -> None:
        """Validate that required configuration is present."""
        pass

    @abstractmethod
    async def create_payment(
        self,
        order_id: int,
        amount: float,
        description: str,
        return_url: str,
        webhook_url: str,
        metadata: Optional[dict] = None
    ) -> PaymentResult:
        """Create a payment and return URL for user redirect."""
        pass

    @abstractmethod
    async def verify_webhook(self, payload: dict, headers: dict) -> WebhookVerificationResult:
        """Verify webhook payload and return verification result."""
        pass

    @property
    @abstractmethod
    def provider_type(self) -> PaymentProvider:
        """Return the provider type enum."""
        pass


class PaymentProviderNotConfigured(Exception):
    """Raised when a payment provider is not configured."""

    def __init__(self, provider: PaymentProvider):
        self.provider = provider
        super().__init__(f"Payment provider {provider.value} is not configured. Add credentials to .env")


def get_provider(provider: PaymentProvider) -> PaymentProviderBase:
    """Factory function to get payment provider instance."""
    from backend.payments.liqpay import LiqPayProvider
    from backend.payments.nowpayments import NowPaymentsProvider
    from backend.payments.wayforpay import WayForPayProvider
    from backend.payments.fondy import FondyProvider
    from backend.payments.monobank import MonobankProvider
    from backend.payments.cryptocloud import CryptoCloudProvider

    providers = {
        PaymentProvider.LIQPAY: LiqPayProvider,
        PaymentProvider.NOWPAYMENTS: NowPaymentsProvider,
        PaymentProvider.WAYFORPAY: WayForPayProvider,
        PaymentProvider.FONDY: FondyProvider,
        PaymentProvider.MONOBANK: MonobankProvider,
        PaymentProvider.CRYPTOCLOUD: CryptoCloudProvider,
    }

    provider_class = providers.get(provider)
    if not provider_class:
        raise ValueError(f"Unknown payment provider: {provider}")

    # Import config here to avoid circular imports
    from backend.config import settings

    # Get config for the specific provider
    config_map = {
        PaymentProvider.LIQPAY: {
            "public_key": settings.LIQPAY_PUBLIC_KEY,
            "private_key": settings.LIQPAY_PRIVATE_KEY,
            "sandbox": settings.LIQPAY_SANDBOX,
            "webhook_url": settings.LIQPAY_WEBHOOK_URL,
        },
        PaymentProvider.NOWPAYMENTS: {
            "api_key": settings.NOWPAYMENTS_API_KEY,
            "ipn_secret": settings.NOWPAYMENTS_IPN_SECRET,
            "sandbox": settings.NOWPAYMENTS_SANDBOX,
            "webhook_url": settings.NOWPAYMENTS_WEBHOOK_URL,
        },
        PaymentProvider.WAYFORPAY: {
            "merchant_account": settings.WAYFORPAY_MERCHANT_ACCOUNT,
            "merchant_secret": settings.WAYFORPAY_MERCHANT_SECRET,
            "sandbox": settings.WAYFORPAY_SANDBOX,
        },
        PaymentProvider.FONDY: {
            "merchant_id": settings.FONDY_MERCHANT_ID,
            "secret_key": settings.FONDY_SECRET_KEY,
            "sandbox": settings.FONDY_SANDBOX,
        },
        PaymentProvider.MONOBANK: {
            "api_token": settings.MONOBANK_API_TOKEN,
            "webhook_secret": settings.MONOBANK_WEBHOOK_SECRET,
        },
        PaymentProvider.CRYPTOCLOUD: {
            "api_key": settings.CRYPTOCLOUD_API_KEY,
            "shop_id": settings.CRYPTOCLOUD_SHOP_ID,
            "webhook_secret": settings.CRYPTOCLOUD_WEBHOOK_SECRET,
        },
    }

    config = config_map.get(provider, {})
    return provider_class(config)
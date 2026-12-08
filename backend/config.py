from pydantic_settings import BaseSettings
from typing import Optional
from functools import lru_cache


class Settings(BaseSettings):
    # Bot
    BOT_TOKEN: str = ""
    MINI_APP_URL: str = ""

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/uc_bot.db"

    # Admin
    ADMIN_CHAT_ID: str = ""
    ADMIN_WEBHOOK_SECRET: str = "changeme-secret-header-value"

    # Currency
    USD_TO_UAH_RATE: float = 45.50

    # LiqPay
    LIQPAY_PUBLIC_KEY: str = ""
    LIQPAY_PRIVATE_KEY: str = ""
    LIQPAY_SANDBOX: bool = True
    LIQPAY_WEBHOOK_URL: str = ""

    # NOWPayments
    NOWPAYMENTS_API_KEY: str = ""
    NOWPAYMENTS_IPN_SECRET: str = ""
    NOWPAYMENTS_SANDBOX: bool = True
    NOWPAYMENTS_WEBHOOK_URL: str = ""

    # WayForPay (stub)
    WAYFORPAY_MERCHANT_ACCOUNT: str = ""
    WAYFORPAY_MERCHANT_SECRET: str = ""
    WAYFORPAY_SANDBOX: bool = True

    # Fondy (stub)
    FONDY_MERCHANT_ID: str = ""
    FONDY_SECRET_KEY: str = ""
    FONDY_SANDBOX: bool = True

    # Monobank (stub)
    MONOBANK_API_TOKEN: str = ""
    MONOBANK_WEBHOOK_SECRET: str = ""

    # CryptoCloud (stub)
    CRYPTOCLOUD_API_KEY: str = ""
    CRYPTOCLOUD_SHOP_ID: str = ""
    CRYPTOCLOUD_WEBHOOK_SECRET: str = ""

    # UC Supplier (future)
    UC_SUPPLIER_API_URL: str = ""
    UC_SUPPLIER_API_KEY: str = ""
    UC_SUPPLIER_MERCHANT_ID: str = ""

    # App
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000
    DEBUG: bool = True

    class Config:
        env_file = ".env"
        case_sensitive = True


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
from pydantic_settings import BaseSettings
from functools import lru_cache


class BotSettings(BaseSettings):
    BOT_TOKEN: str = ""
    MINI_APP_URL: str = ""
    ADMIN_CHAT_ID: str = ""
    ADMIN_WEBHOOK_SECRET: str = "changeme-secret-header-value"
    USD_TO_UAH_RATE: float = 45.50

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "allow"


@lru_cache
def get_bot_settings() -> BotSettings:
    return BotSettings()


bot_settings = get_bot_settings()
from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./voiceflow.db"
    app_origin: str = "http://localhost:3000"
    cookie_secure: bool = False
    speech_provider: Literal["disabled", "openai", "whisper_cpp", "whisper"] = "disabled"
    openai_api_key: SecretStr = SecretStr("")
    openai_language_field: Literal["languages", "language"] = "languages"
    openai_transcription_model: str = "gpt-transcribe"
    openai_format_model: str = ""
    whisper_binary: str = ""
    whisper_model_path: str = ""
    whisper_max_concurrency: int = 1
    max_upload_bytes: int = 16 * 1024 * 1024
    max_audio_seconds: int = 300
    maximum_daily_audio_seconds: int = 1800
    ffmpeg_binary: str = "ffmpeg"
    max_manual_ai_requests_per_day: int = 40
    stripe_secret_key: SecretStr = SecretStr("")
    stripe_webhook_secret: SecretStr = SecretStr("")
    stripe_api_version: str = "2026-11-18.endive"
    stripe_price_monthly: str = ""
    stripe_price_annual: str = ""
    stripe_pro_daily_audio_seconds: int = 7200

    @model_validator(mode="after")
    def validate_deployment(self):
        if self.cookie_secure and not self.app_origin.startswith("https://"):
            raise ValueError("Secure cookies require an HTTPS APP_ORIGIN")
        if self.whisper_max_concurrency < 1:
            raise ValueError("Inference concurrency must be positive")
        return self


@lru_cache
def settings() -> Settings:
    return Settings()

import os
from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "KrishiMitra AI Smart Farming Assistant"
    environment: str = os.getenv("ENVIRONMENT", "development")
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://krishimitra:krishimitra_pass@localhost:5432/krishimitra",
    )
    jwt_secret: str = os.getenv("JWT_SECRET", "")
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 120
    refresh_token_expire_days: int = 7

    # IBM watsonx.ai & Granite
    watsonx_api_key: str = os.getenv("WATSONX_API_KEY", "")
    watsonx_project_id: str = os.getenv("WATSONX_PROJECT_ID", "")
    watsonx_url: str = os.getenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com")
    watsonx_model_id: str = os.getenv("WATSONX_MODEL_ID", "ibm/granite-3-8b-instruct")

    # External adapters
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    openweather_api_key: str = os.getenv("OPENWEATHER_API_KEY", "")
    enam_api_key: str = os.getenv("ENAM_API_KEY", "")
    allowed_origins: str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173")

    @property
    def watsonx_configured(self) -> bool:
        return bool(self.watsonx_api_key.strip() and self.watsonx_project_id.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AthletiQ AI Scoring & CV Microservice"
    ai_service_shared_secret: str = "replace-with-internal-ai-service-secret"
    shared_dir: Path = Path(__file__).resolve().parents[2] / "shared"
    model_registry_dir: Path = Path(__file__).resolve().parents[1] / "model_registry"
    min_consistency_obs: int = 5
    min_improvement_obs_per_period: int = 3
    min_metrics_coverage_ratio: float = 0.5
    max_video_duration_sec: int = 60

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

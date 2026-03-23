from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    openrouter_api_key: str = ""
    redis_url: str = ""
    data_dir: str = "data"
    default_model: str = "minimax/minimax-m2.5:free"
    db_path: str = "sap_o2c.db"
    sql_timeout: int = 5
    sql_max_rows: int = 1000
    session_ttl: int = 86400  # 24 hours
    allowed_origins: str = "*"

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()

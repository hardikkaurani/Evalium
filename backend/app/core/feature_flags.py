from app.config.config import settings

DEFAULT_FLAGS: dict[str, bool] = {
    "credentials_auth": True,
    "google_oauth": True,
    "rag_evaluation": True,
    "safety_guardrails": True,
    "async_jobs": True,
}


def get_feature_flags() -> dict[str, bool]:
    """Returns effective feature flags merged with runtime environment overrides."""
    merged = dict(DEFAULT_FLAGS)
    overrides = getattr(settings, "FEATURE_FLAGS", {}) or {}
    for key, value in overrides.items():
        merged[str(key)] = bool(value)
    return merged


def is_feature_enabled(flag_name: str, default: bool = False) -> bool:
    """Checks whether a named feature flag is enabled."""
    return get_feature_flags().get(flag_name, default)

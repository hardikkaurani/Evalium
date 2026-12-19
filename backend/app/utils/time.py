from datetime import datetime, timezone


def get_utc_now() -> datetime:
    """Returns the current UTC time as a timezone-aware datetime object."""
    return datetime.now(timezone.utc)


def utcnow_naive() -> datetime:
    """Returns the current UTC time as a naive datetime for TIMESTAMP WITHOUT TIME ZONE columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_to_utc_aware(dt: datetime) -> datetime:
    """Normalizes a naive (assumed UTC) or timezone-aware datetime to UTC-aware."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def is_expired(expires_at: datetime | None, now: datetime | None = None) -> bool:
    """Safely checks whether an optional naive or aware timestamp is in the past (UTC)."""
    if expires_at is None:
        return False
    ref_now = normalize_to_utc_aware(now) if now is not None else get_utc_now()
    return normalize_to_utc_aware(expires_at) < ref_now


def format_datetime(dt: datetime) -> str:
    """Formats a datetime object to ISO 8601 string format (e.g. YYYY-MM-DDTHH:MM:SS.ffffff+00:00)."""
    return dt.isoformat()

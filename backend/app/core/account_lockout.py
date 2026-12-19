import time

import structlog

from app.core.redis import redis_manager

logger = structlog.get_logger()


class AccountLockoutGuard:
    """Per-account brute-force protection with Redis and in-memory fallback."""

    MAX_FAILED_ATTEMPTS = 5
    LOCKOUT_SECONDS = 900  # 15 minutes
    _memory_failures: dict[str, tuple[int, float]] = {}
    _memory_lockouts: dict[str, float] = {}

    @classmethod
    async def is_locked(cls, identifier: str) -> bool:
        """Returns True if the account identifier is currently locked out."""
        key_id = identifier.strip().lower()
        client = None
        try:
            client = redis_manager.get_client()
        except Exception:
            client = None

        if client:
            locked = await client.get(f"auth_lock:{key_id}")
            return locked is not None

        until = cls._memory_lockouts.get(key_id)
        if until is None:
            return False
        if until <= time.time():
            cls._memory_lockouts.pop(key_id, None)
            return False
        return True

    @classmethod
    async def record_failure(cls, identifier: str) -> bool:
        """Increments failed attempts and locks the account if threshold is reached."""
        key_id = identifier.strip().lower()
        client = None
        try:
            client = redis_manager.get_client()
        except Exception:
            client = None

        if client:
            fail_key = f"auth_fail:{key_id}"
            count = await client.incr(fail_key)
            if count == 1:
                await client.expire(fail_key, cls.LOCKOUT_SECONDS)
            if count >= cls.MAX_FAILED_ATTEMPTS:
                await client.set(f"auth_lock:{key_id}", "1", ex=cls.LOCKOUT_SECONDS)
                logger.warning("Account locked due to failed attempts", account=key_id)
                return True
            return False

        now = time.time()
        count, window_end = cls._memory_failures.get(
            key_id, (0, now + cls.LOCKOUT_SECONDS)
        )
        if window_end <= now:
            count = 0
            window_end = now + cls.LOCKOUT_SECONDS
        count += 1
        cls._memory_failures[key_id] = (count, window_end)
        if count >= cls.MAX_FAILED_ATTEMPTS:
            cls._memory_lockouts[key_id] = now + cls.LOCKOUT_SECONDS
            logger.warning("Account locked due to failed attempts", account=key_id)
            return True
        return False

    @classmethod
    async def reset(cls, identifier: str) -> None:
        """Clears failed attempt counters and lockout state on successful login or reset."""
        key_id = identifier.strip().lower()
        client = None
        try:
            client = redis_manager.get_client()
        except Exception:
            client = None

        if client:
            await client.delete(f"auth_fail:{key_id}", f"auth_lock:{key_id}")
        cls._memory_failures.pop(key_id, None)
        cls._memory_lockouts.pop(key_id, None)

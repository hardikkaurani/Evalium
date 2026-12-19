import time
from enum import Enum
from typing import Any, Awaitable, Callable, TypeVar

import structlog

logger = structlog.get_logger()
T = TypeVar("T")


class CircuitState(str, Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


class CircuitBreakerOpenError(RuntimeError):
    """Raised when a circuit breaker is open and rejects calls fast."""


class CircuitBreaker:
    """Lightweight async circuit breaker for external providers and webhooks."""

    def __init__(
        self,
        name: str,
        failure_threshold: int = 5,
        recovery_timeout_seconds: float = 30.0,
    ) -> None:
        self.name = name
        self.failure_threshold = failure_threshold
        self.recovery_timeout_seconds = recovery_timeout_seconds
        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.opened_at: float | None = None

    def _refresh_state(self) -> None:
        if (
            self.state == CircuitState.OPEN
            and self.opened_at is not None
            and (time.monotonic() - self.opened_at) >= self.recovery_timeout_seconds
        ):
            self.state = CircuitState.HALF_OPEN

    async def call(
        self, func: Callable[..., Awaitable[T]], *args: Any, **kwargs: Any
    ) -> T:
        """Executes an async callable guarded by the circuit breaker."""
        self._refresh_state()
        if self.state == CircuitState.OPEN:
            raise CircuitBreakerOpenError(
                f"Circuit breaker '{self.name}' is OPEN; rejecting call."
            )

        try:
            result = await func(*args, **kwargs)
        except Exception:
            self.failure_count += 1
            if (
                self.state == CircuitState.HALF_OPEN
                or self.failure_count >= self.failure_threshold
            ):
                self.state = CircuitState.OPEN
                self.opened_at = time.monotonic()
                logger.warning(
                    "Circuit breaker opened",
                    breaker=self.name,
                    failures=self.failure_count,
                )
            raise

        self.failure_count = 0
        self.opened_at = None
        self.state = CircuitState.CLOSED
        return result

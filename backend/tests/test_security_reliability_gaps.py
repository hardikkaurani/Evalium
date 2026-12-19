from unittest.mock import MagicMock, patch

import pytest

from app.core.account_lockout import AccountLockoutGuard
from app.core.circuit_breaker import (
    CircuitBreaker,
    CircuitBreakerOpenError,
    CircuitState,
)
from app.core.email import send_password_reset_email
from app.core.feature_flags import get_feature_flags, is_feature_enabled


@pytest.mark.asyncio
async def test_account_lockout_guard_locks_and_resets():
    """Verify per-account lockout triggers after 5 failures and clears on reset."""
    email = "lockout-test@example.com"
    await AccountLockoutGuard.reset(email)
    assert await AccountLockoutGuard.is_locked(email) is False

    for idx in range(AccountLockoutGuard.MAX_FAILED_ATTEMPTS - 1):
        locked = await AccountLockoutGuard.record_failure(email)
        assert locked is False, f"Should not lock on attempt {idx + 1}"
        assert await AccountLockoutGuard.is_locked(email) is False

    locked = await AccountLockoutGuard.record_failure(email)
    assert locked is True
    assert await AccountLockoutGuard.is_locked(email) is True

    await AccountLockoutGuard.reset(email)
    assert await AccountLockoutGuard.is_locked(email) is False


@pytest.mark.asyncio
async def test_circuit_breaker_transitions():
    """Verify CLOSED -> OPEN -> HALF_OPEN -> CLOSED state transitions."""
    breaker = CircuitBreaker(
        "test-provider", failure_threshold=2, recovery_timeout_seconds=0.05
    )

    async def failing_call():
        raise ConnectionError("upstream down")

    async def healthy_call():
        return "ok"

    for _ in range(2):
        with pytest.raises(ConnectionError):
            await breaker.call(failing_call)

    assert breaker.state == CircuitState.OPEN
    with pytest.raises(CircuitBreakerOpenError):
        await breaker.call(healthy_call)

    # Wait past recovery timeout -> HALF_OPEN -> success -> CLOSED
    import asyncio

    await asyncio.sleep(0.06)
    res = await breaker.call(healthy_call)
    assert res == "ok"
    assert breaker.state == CircuitState.CLOSED
    assert breaker.failure_count == 0


def test_feature_flags_defaults_and_overrides():
    """Verify default feature flags and Settings.FEATURE_FLAGS overrides."""
    flags = get_feature_flags()
    assert flags["credentials_auth"] is True
    assert is_feature_enabled("rag_evaluation") is True
    assert is_feature_enabled("nonexistent_flag", default=False) is False

    with patch(
        "app.core.feature_flags.settings.FEATURE_FLAGS", {"rag_evaluation": False}
    ):
        assert is_feature_enabled("rag_evaluation") is False


@pytest.mark.asyncio
async def test_send_password_reset_email_when_configured_and_unconfigured():
    """Verify SMTP password reset email skips when unconfigured and sends when configured."""
    with patch("app.core.email.settings.SMTP_HOST", None):
        sent = await send_password_reset_email("user@example.com", "tok_123")
        assert sent is False

    mock_smtp = MagicMock()
    with (
        patch("app.core.email.settings.SMTP_HOST", "smtp.example.com"),
        patch("app.core.email.settings.SMTP_PORT", 587),
        patch("app.core.email.settings.SMTP_USER", "mailer@example.com"),
        patch("app.core.email.settings.SMTP_USE_TLS", True),
        patch("app.core.email.smtplib.SMTP", return_value=mock_smtp),
    ):
        sent = await send_password_reset_email("user@example.com", "tok_123")
        assert sent is True
        mock_smtp.__enter__.return_value.send_message.assert_called_once()

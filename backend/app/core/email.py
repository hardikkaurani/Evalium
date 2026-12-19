import asyncio
import smtplib
from email.message import EmailMessage

import structlog

from app.config.config import settings

logger = structlog.get_logger()


def _send_smtp_message(to_email: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = (
        settings.SMTP_FROM_EMAIL or settings.SMTP_USER or "no-reply@evalium.dev"
    )
    msg["To"] = to_email
    msg.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        if settings.SMTP_USE_TLS:
            server.starttls()
        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD.get_secret_value())
        server.send_message(msg)


async def send_password_reset_email(to_email: str, reset_token: str) -> bool:
    """Sends a password reset email when SMTP is configured; returns True if sent."""
    if not settings.SMTP_HOST:
        logger.info("SMTP not configured; skipping password reset email dispatch")
        return False

    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/forgot-password"
    body = (
        "You requested a password reset for your Evalium account.\n\n"
        f"Reset URL: {reset_url}\n"
        f"Single-use reset token (expires in 15 minutes): {reset_token}\n\n"
        "If you did not request this, you can safely ignore this email."
    )
    await asyncio.to_thread(
        _send_smtp_message,
        to_email,
        "Evalium Password Reset",
        body,
    )
    logger.info("Password reset email dispatched via SMTP")
    return True

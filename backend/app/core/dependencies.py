import uuid
from typing import Any, AsyncGenerator, Optional

import structlog
from fastapi import Depends, Header, HTTPException, Request, status
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.config.config import Settings, settings
from app.core.redis import redis_manager
from app.database.session import get_db as db_generator
from app.enterprise.services.apikey_service import EnterpriseAPIKeyService

logger = structlog.get_logger()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency provider to obtain an asynchronous database session."""
    async for session in db_generator():
        yield session


def get_settings() -> Settings:
    """Dependency provider to obtain application configuration settings."""
    return settings


def get_redis() -> Redis:
    """Dependency provider to obtain the active Redis client."""
    return redis_manager.get_client()


def get_logger() -> structlog.stdlib.BoundLogger:
    """Dependency provider to obtain the structured logger."""
    return logger


async def validate_api_key(token: str, db: AsyncSession):
    """Validate an API key token and return the associated API key record."""
    if not token:
        return None
    key_service = EnterpriseAPIKeyService()
    return await key_service.validate_key(db, token)


def extract_workspace_id(api_key_record: Any) -> Optional[str]:
    """Safely extract and normalize workspace_id UUID string from authenticated API key record."""
    if not api_key_record:
        return None
    raw_ws_id = getattr(api_key_record, "workspace_id", None)
    if raw_ws_id is None or raw_ws_id == "":
        return None
    if isinstance(raw_ws_id, uuid.UUID):
        return str(raw_ws_id)
    try:
        return str(uuid.UUID(str(raw_ws_id).strip()))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid workspace_id associated with API key.",
        ) from exc


_extract_workspace_id = extract_workspace_id


async def get_current_api_key(
    x_api_key: Optional[str] = Header(None, alias="X-API-Key"),
    db: AsyncSession = Depends(get_db),
    request: Request = None,
):
    """Validate API key from X-API-Key header and return the associated API key record."""
    if not x_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing API key. Provide it via X-API-Key header.",
            headers={"WWW-Authenticate": "ApiKey"},
        )

    api_key_record = await validate_api_key(x_api_key, db)
    if not api_key_record:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or inactive API key.",
            headers={"WWW-Authenticate": "ApiKey"},
        )

    if request is not None:
        action = "read" if request.method in ("GET", "HEAD", "OPTIONS") else "write"
        parts = request.url.path.strip("/").split("/")
        resource = parts[2] if len(parts) > 2 else "all"
        resource = {"experiments": "evaluations"}.get(resource, resource)
        scopes = set(api_key_record.scopes or [])
        if "/jobs/scheduler" in request.url.path and not scopes.intersection(
            {"*", "admin:scheduler"}
        ):
            raise HTTPException(
                status_code=403, detail="Server administration scope required"
            )
        if not scopes.intersection({"*", f"{action}:all", f"{action}:{resource}"}):
            raise HTTPException(
                status_code=403, detail="API key scope does not permit this action"
            )

    ws_id = extract_workspace_id(api_key_record)
    user_id = (
        str(
            getattr(api_key_record, "user_id", "")
            or getattr(api_key_record, "created_by", "")
            or ""
        )
        or None
    )
    org_id = (
        str(
            getattr(api_key_record, "org_id", "")
            or getattr(api_key_record, "organization_id", "")
            or ""
        )
        or None
    )

    bind_dict = {}
    if ws_id:
        bind_dict["workspace_id"] = ws_id
    if user_id:
        bind_dict["user_id"] = user_id
    if org_id:
        bind_dict["org_id"] = org_id

    if bind_dict:
        structlog.contextvars.bind_contextvars(**bind_dict)

    return api_key_record


async def get_optional_api_key(
    x_api_key: Optional[str] = Header(None, alias="X-API-Key"),
    db: AsyncSession = Depends(get_db),
) -> Optional[Any]:
    """Optionally validate API key from X-API-Key header if provided, returning None otherwise."""
    if not x_api_key:
        return None
    try:
        return await get_current_api_key(x_api_key, db)
    except HTTPException:
        return None

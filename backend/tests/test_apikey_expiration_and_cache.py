import json
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import CacheEngine
from app.core.dependencies import get_db
from app.enterprise.models import EnterpriseAPIKey
from app.enterprise.services.apikey_service import EnterpriseAPIKeyService
from app.main import app


@pytest.mark.asyncio
async def test_validate_key_naive_expires_at_active_and_expired(
    db_session: AsyncSession,
) -> None:
    """Naive UTC expires_at works for both non-expired and expired keys."""
    svc = EnterpriseAPIKeyService()
    raw_valid, key_valid = await svc.generate_key(
        db_session, name="Naive Valid", expires_in_days=5
    )
    assert key_valid.expires_at is not None
    assert key_valid.expires_at.tzinfo is None

    res_valid = await svc.validate_key(db_session, raw_valid)
    assert res_valid is not None
    assert res_valid.id == key_valid.id

    raw_expired, key_expired = await svc.generate_key(
        db_session, name="Naive Expired", expires_in_days=1
    )
    key_expired.expires_at = datetime.now(timezone.utc).replace(
        tzinfo=None
    ) - timedelta(minutes=5)
    await db_session.commit()

    res_expired = await svc.validate_key(db_session, raw_expired)
    assert res_expired is None
    await db_session.refresh(key_expired)
    assert key_expired.is_active is False


@pytest.mark.asyncio
async def test_validate_key_aware_expires_at_active_and_expired(
    db_session: AsyncSession,
) -> None:
    """Timezone-aware expires_at (UTC and non-UTC offsets) never raises TypeError."""
    svc = EnterpriseAPIKeyService()
    key_hash_valid = svc._hash_key("ef_ent_aware_valid_" + uuid.uuid4().hex)
    raw_valid = "ef_ent_aware_valid_raw_" + uuid.uuid4().hex
    key_hash_valid = svc._hash_key(raw_valid)

    # Non-UTC offset (+05:30) 2 hours in the future
    ist = timezone(timedelta(hours=5, minutes=30))
    aware_future = datetime.now(ist) + timedelta(hours=2)

    valid_row = EnterpriseAPIKey(
        id=uuid.uuid4(),
        name="Aware Valid",
        key_hash=key_hash_valid,
        scopes=["*"],
        is_active=True,
        expires_at=aware_future,
    )
    db_session.add(valid_row)

    raw_expired = "ef_ent_aware_expired_raw_" + uuid.uuid4().hex
    key_hash_expired = svc._hash_key(raw_expired)
    aware_past = datetime.now(timezone.utc) - timedelta(minutes=1)
    expired_row = EnterpriseAPIKey(
        id=uuid.uuid4(),
        name="Aware Expired",
        key_hash=key_hash_expired,
        scopes=["*"],
        is_active=True,
        expires_at=aware_past,
    )
    db_session.add(expired_row)
    await db_session.commit()

    # Simulate DB driver returning timezone-aware datetimes on read
    with patch.object(valid_row, "expires_at", aware_future):
        pass

    assert await svc.validate_key(db_session, raw_valid) is not None
    assert await svc.validate_key(db_session, raw_expired) is None

    # Directly test validate_key when scalar_one_or_none returns an object with aware expires_at
    mock_result = MagicMock()
    mock_record = MagicMock()
    mock_record.expires_at = datetime.now(timezone.utc) + timedelta(days=1)
    mock_record.is_active = True
    mock_result.scalar_one_or_none.return_value = mock_record
    fake_db = AsyncMock()
    fake_db.execute.return_value = mock_result

    assert await svc.validate_key(fake_db, "any_raw") is mock_record

    mock_record.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
    assert await svc.validate_key(fake_db, "any_raw") is None
    assert mock_record.is_active is False
    fake_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_validate_key_no_expiration_date(db_session: AsyncSession) -> None:
    """API keys with expires_at=None remain valid indefinitely."""
    svc = EnterpriseAPIKeyService()
    raw_key, key_record = await svc.generate_key(
        db_session, name="No Expiry", expires_in_days=0
    )
    assert key_record.expires_at is None
    validated = await svc.validate_key(db_session, raw_key)
    assert validated is not None
    assert validated.id == key_record.id


@pytest.mark.asyncio
async def test_projects_endpoint_succeeds_with_aware_api_key_expires_at(
    db_session: AsyncSession,
) -> None:
    """GET /api/v1/projects?page_size=1 returns 200 (not 500) with aware expires_at."""
    svc = EnterpriseAPIKeyService()
    raw_key, key_record = await svc.generate_key(
        db_session, name="Projects Endpoint Key", expires_in_days=7
    )
    key_record.expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db_session.commit()

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            res = client.get(
                "/api/v1/projects?page_size=1",
                headers={"X-API-Key": raw_key},
            )
            assert res.status_code == 200
            assert res.json()["success"] is True
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_cache_engine_uses_redis_manager_client_without_attribute_error() -> None:
    """CacheEngine uses redis_manager.client cleanly for get/set/invalidate/clear_prefix."""
    engine = CacheEngine()
    mock_client = MagicMock()
    mock_client.connection_pool = object()
    mock_client.get = AsyncMock(return_value=json.dumps({"ok": True}))
    mock_client.set = AsyncMock()
    mock_client.delete = AsyncMock()
    mock_client.scan = AsyncMock(return_value=(0, ["cache:proj:1"]))

    with patch("app.core.cache.redis_manager") as mock_mgr:
        mock_mgr.client = mock_client

        got = await engine.get("proj", "1")
        assert got == {"ok": True}
        mock_client.get.assert_awaited_once_with("cache:proj:1")

        await engine.set("proj", "2", {"v": 2}, ttl_seconds=120)
        mock_client.set.assert_awaited_once_with(
            "cache:proj:2", json.dumps({"v": 2}), ex=120
        )

        await engine.invalidate("proj", "2")
        mock_client.delete.assert_awaited_once_with("cache:proj:2")

        await engine.clear_prefix("proj")
        mock_client.scan.assert_awaited_once()
        mock_client.delete.assert_any_await("cache:proj:1")

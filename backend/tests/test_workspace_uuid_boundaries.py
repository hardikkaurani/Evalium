import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_api_key, get_db
from app.core.exceptions import ValidationException
from app.main import app
from app.platform.services.plugin_registry import PluginRegistryService
from app.schemas.project import ProjectCreate
from app.services.project import ProjectService


def test_project_api_rejects_invalid_workspace_id_and_accepts_valid_uuid(
    client: TestClient,
) -> None:
    """Invalid workspace_id returns 400 (never 500); valid uppercase UUID normalizes cleanly."""
    bad_res = client.post(
        "/api/v1/projects",
        json={"name": "Bad WS Project", "workspace_id": "not-a-valid-uuid"},
    )
    assert bad_res.status_code == 400

    valid_ws = str(uuid.uuid4()).upper()
    ok_res = client.post(
        "/api/v1/projects",
        json={"name": "Valid WS Project", "workspace_id": valid_ws},
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["data"]["name"] == "Valid WS Project"


def test_project_api_rejects_invalid_api_key_workspace_id(
    db_session: AsyncSession,
) -> None:
    """API key carrying a malformed workspace_id returns 400 instead of 500."""

    async def override_get_db():
        yield db_session

    bad_key = SimpleNamespace(
        id="key_bad_ws",
        workspace_id="not-a-uuid",
        organization_id=None,
        scopes=["*"],
    )
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_api_key] = lambda: bad_key

    try:
        with TestClient(app) as c:
            res = c.post("/api/v1/projects", json={"name": "Should Reject"})
            assert res.status_code == 400
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_project_service_validates_and_normalizes_workspace_id(
    db_session: AsyncSession,
) -> None:
    """ProjectService validates workspace_id on create/get/list and normalizes valid UUIDs."""
    svc = ProjectService(db_session)

    with pytest.raises(ValidationException):
        await svc.create_project(
            ProjectCreate(name="Invalid Service WS"),
            workspace_id="bad-ws-id",
        )

    with pytest.raises(ValidationException):
        await svc.list_projects(workspace_id="bad-ws-id")

    raw_ws = str(uuid.uuid4())
    created = await svc.create_project(
        ProjectCreate(name="Normalized Service Project"),
        workspace_id=raw_ws.upper(),
    )
    assert created.workspace_id == raw_ws.lower()

    fetched = await svc.get_project(created.id, workspace_id=raw_ws)
    assert fetched.id == created.id


def test_plugin_api_rejects_invalid_workspace_id_and_creates_with_valid_uuid(
    client: TestClient,
) -> None:
    """Plugin registration rejects invalid workspace_id with 400 and persists valid UUID."""
    bad_res = client.post(
        "/api/v1/plugins",
        json={
            "name": "Bad WS Plugin",
            "identifier": f"com.evalium.bad-{uuid.uuid4().hex[:6]}",
            "version": "1.0.0",
            "plugin_type": "metric",
            "capabilities": ["metric:compute"],
            "workspace_id": "invalid-ws",
        },
    )
    assert bad_res.status_code == 400

    valid_ws = str(uuid.uuid4())
    ok_res = client.post(
        "/api/v1/plugins",
        json={
            "name": "Valid WS Plugin",
            "identifier": f"com.evalium.good-{uuid.uuid4().hex[:6]}",
            "version": "1.0.0",
            "plugin_type": "metric",
            "capabilities": ["metric:compute"],
            "workspace_id": valid_ws.upper(),
        },
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["data"]["workspace_id"] == valid_ws.lower()


@pytest.mark.asyncio
async def test_plugin_registry_service_validates_workspace_id(
    db_session: AsyncSession,
) -> None:
    """PluginRegistryService rejects non-UUID workspace_id with ValidationException."""
    svc = PluginRegistryService()

    with pytest.raises(ValidationException):
        await svc.register_plugin(
            db=db_session,
            name="Invalid Plugin",
            identifier="com.evalium.invalid-svc",
            version="1.0.0",
            plugin_type="metric",
            capabilities=["metric:compute"],
            workspace_id="not-a-uuid",  # type: ignore[arg-type]
        )

    with pytest.raises(ValidationException):
        await svc.list_plugins(db=db_session, workspace_id="not-a-uuid")

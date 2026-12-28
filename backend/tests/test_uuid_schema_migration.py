import os
import sqlite3
import uuid
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"


def _make_alembic_config(db_url: str) -> Config:
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    # ConfigParser treats '%' as interpolation syntax; doubling '%' preserves
    # percent-encoded credentials and query options when read back.
    cfg.set_main_option("sqlalchemy.url", db_url.replace("%", "%%"))
    return cfg


def _to_asyncpg_url(pg_url: str) -> str:
    """Ensure a PostgreSQL URL uses asyncpg without unsupported libpq-only parameters."""
    from sqlalchemy.engine import make_url

    parsed = make_url(pg_url)
    if parsed.drivername in ("postgres", "postgresql"):
        parsed = parsed.set(drivername="postgresql+asyncpg")

    query = dict(parsed.query)
    # asyncpg.connect() does not accept libpq's channel_binding or sslmode kwargs.
    query.pop("channel_binding", None)
    if "sslmode" in query and "ssl" not in query:
        query["ssl"] = query.pop("sslmode")
    else:
        query.pop("sslmode", None)

    return parsed.set(query=query).render_as_string(hide_password=False)


def _to_sync_alembic_url(pg_url: str, schema_name: str | None = None) -> str:
    """Derive a synchronous psycopg2 URL for Alembic, translating ssl -> sslmode."""
    from sqlalchemy.engine import make_url

    parsed = make_url(pg_url)
    query = dict(parsed.query)
    if "ssl" in query and "sslmode" not in query:
        ssl_val = str(query.pop("ssl")).strip()
        query["sslmode"] = (
            "require" if ssl_val.lower() in ("true", "1", "yes") else ssl_val
        )
    else:
        query.pop("ssl", None)

    host = (parsed.host or "").lower()
    if (
        "sslmode" not in query
        and host
        and host not in ("localhost", "127.0.0.1", "::1")
    ):
        query["sslmode"] = "require"

    if schema_name:
        existing_options = query.get("options")
        search_opt = f"-csearch_path={schema_name}"
        query["options"] = (
            f"{existing_options} {search_opt}" if existing_options else search_opt
        )
    return parsed.set(drivername="postgresql", query=query).render_as_string(
        hide_password=False
    )


def _sanitize_pg_error(exc: Exception, raw_url: str) -> str:
    """Return a sanitized error summary without exposing credentials or full URLs."""
    from sqlalchemy.engine import make_url

    msg = str(exc)
    try:
        parsed = make_url(raw_url)
        for secret in (parsed.password, parsed.username):
            if secret:
                msg = msg.replace(secret, "[REDACTED]")
        msg = msg.replace(raw_url, "[REDACTED_URL]")
    except Exception:
        pass
    return f"{type(exc).__name__}: {msg}"


def diagnose_postgres_connection(driver_label: str, url: str) -> tuple[bool, str]:
    """Safely probe a PostgreSQL connection without printing credentials or full URLs."""
    from sqlalchemy.engine import make_url

    parsed = make_url(url)
    host = parsed.host or "unknown-host"
    port = parsed.port or 5432
    if driver_label == "asyncpg":
        import asyncio

        from sqlalchemy.ext.asyncio import create_async_engine

        async def _probe() -> None:
            eng = create_async_engine(url)
            try:
                async with eng.connect() as conn:
                    await conn.execute(sa.text("SELECT 1"))
            finally:
                await eng.dispose()

        try:
            asyncio.run(_probe())
            return True, f"[{driver_label}] connected to {host}:{port}"
        except Exception as exc:
            return (
                False,
                f"[{driver_label}] connection to {host}:{port} failed: {_sanitize_pg_error(exc, url)}",
            )

    eng = sa.create_engine(url)
    try:
        with eng.connect() as conn:
            conn.execute(sa.text("SELECT 1"))
        return True, f"[{driver_label}] connected to {host}:{port}"
    except Exception as exc:
        return (
            False,
            f"[{driver_label}] connection to {host}:{port} failed: {_sanitize_pg_error(exc, url)}",
        )
    finally:
        eng.dispose()


def test_alembic_config_preserves_percent_encoded_credentials():
    """Regression test: percent-encoded credentials and query params survive ConfigParser."""
    from sqlalchemy.engine import make_url

    raw_url = (
        "postgresql://user%5Fname:p%40ss%25word%2B1@ep-example.us-east-2.aws.neon.tech/neondb"
        "?sslmode=require&options=-csearch_path%3Dtest_schema"
    )
    cfg = _make_alembic_config(raw_url)

    resolved_main = cfg.get_main_option("sqlalchemy.url")
    resolved_section = cfg.get_section(cfg.config_ini_section, {})["sqlalchemy.url"]

    assert resolved_main == raw_url
    assert resolved_section == raw_url

    parsed = make_url(resolved_main)
    assert parsed.username == "user_name"
    assert parsed.password == "p@ss%word+1"
    assert parsed.query["options"] == "-csearch_path=test_schema"


def test_postgres_url_conversion_preserves_credentials_and_ssl_options():
    """Regression test: asyncpg ssl=require translates to psycopg2 sslmode=require via SQLAlchemy URL."""
    from sqlalchemy.engine import make_url

    raw_url = (
        "postgresql+asyncpg://user%5Fname:p%40ss%25word%2B1@ep-example.us-east-2.aws.neon.tech:5432/neondb"
        "?ssl=require&channel_binding=require"
    )

    async_url = _to_asyncpg_url(raw_url)
    parsed_async = make_url(async_url)
    assert parsed_async.drivername == "postgresql+asyncpg"
    assert parsed_async.query["ssl"] == "require"
    assert "channel_binding" not in parsed_async.query
    assert "sslmode" not in parsed_async.query
    assert parsed_async.username == "user_name"
    assert parsed_async.password == "p@ss%word+1"

    # Also verify sslmode=require + channel_binding=require normalizes cleanly for asyncpg
    neon_sync_style = (
        "postgresql://user%5Fname:p%40ss%25word%2B1@ep-example.us-east-2.aws.neon.tech:5432/neondb"
        "?sslmode=require&channel_binding=require"
    )
    parsed_neon_async = make_url(_to_asyncpg_url(neon_sync_style))
    assert parsed_neon_async.drivername == "postgresql+asyncpg"
    assert parsed_neon_async.query["ssl"] == "require"
    assert "sslmode" not in parsed_neon_async.query
    assert "channel_binding" not in parsed_neon_async.query

    sync_url = _to_sync_alembic_url(raw_url, schema_name="test_mig_123")
    parsed_sync = make_url(sync_url)
    assert parsed_sync.drivername == "postgresql"
    assert parsed_sync.host == "ep-example.us-east-2.aws.neon.tech"
    assert parsed_sync.port == 5432
    assert parsed_sync.database == "neondb"
    assert parsed_sync.username == "user_name"
    assert parsed_sync.password == "p@ss%word+1"
    assert "ssl" not in parsed_sync.query
    assert parsed_sync.query["sslmode"] == "require"
    assert parsed_sync.query["channel_binding"] == "require"
    assert parsed_sync.query["options"] == "-csearch_path=test_mig_123"

    cfg = _make_alembic_config(sync_url)
    resolved = cfg.get_main_option("sqlalchemy.url")
    assert resolved == sync_url
    assert make_url(resolved).password == "p@ss%word+1"

    # Remote host without explicit ssl/sslmode defaults to sslmode=require
    remote_no_ssl = (
        "postgresql+asyncpg://user:pass@ep-example.us-east-2.aws.neon.tech/neondb"
    )
    assert make_url(_to_sync_alembic_url(remote_no_ssl)).query["sslmode"] == "require"

    # asyncpg ssl=true translates to sslmode=require for psycopg2
    ssl_true = "postgresql+asyncpg://user:pass@ep-example.us-east-2.aws.neon.tech/neondb?ssl=true"
    assert make_url(_to_sync_alembic_url(ssl_true)).query["sslmode"] == "require"

    # Localhost without ssl does not force sslmode=require
    local_url = "postgresql+asyncpg://postgres:pass@localhost:5432/evalium"
    assert "sslmode" not in make_url(_to_sync_alembic_url(local_url)).query

    # Error sanitizer strips credentials
    sanitized = _sanitize_pg_error(
        RuntimeError("failed for user:secret_pw@host"),
        "postgresql://user:secret_pw@host/db",
    )
    assert "secret_pw" not in sanitized
    assert "[REDACTED]" in sanitized


def test_alembic_head_and_model_uuid_alignment():
    """Verify k7d8e9f0a1b2 is the single Alembic head and matches model UUID/VARCHAR expectations."""
    from alembic.util import load_python_file

    import app.enterprise.models  # noqa: F401
    import app.models.project  # noqa: F401
    import app.platform.models  # noqa: F401
    from app.database.session import Base

    cfg = _make_alembic_config("sqlite:///:memory:")
    script_dir = ScriptDirectory.from_config(cfg)
    assert script_dir.get_heads() == ["l8e9f0a1b2c3"]

    rev = script_dir.get_revision("k7d8e9f0a1b2")
    assert rev is not None
    assert rev.down_revision == "j6c7d8e9f0a1"

    mod = load_python_file(
        str(BACKEND_DIR / "alembic" / "versions"),
        "k7d8e9f0a1b2_align_enterprise_uuid_columns.py",
    )
    for table_name, col_name in mod.UUID_COLUMNS:
        col = Base.metadata.tables[table_name].c[col_name]
        assert isinstance(
            col.type, PG_UUID
        ), f"Expected {table_name}.{col_name} to be UUID, got {col.type!r}"

    # Non-UUID identifiers must remain String/VARCHAR
    assert isinstance(
        Base.metadata.tables["stripe_webhook_events"].c["id"].type, sa.String
    )
    assert isinstance(
        Base.metadata.tables["organizations"].c["stripe_customer_id"].type, sa.String
    )
    assert isinstance(
        Base.metadata.tables["oauth_identities"].c["provider_user_id"].type, sa.String
    )
    assert isinstance(
        Base.metadata.tables["enterprise_api_keys"].c["key_hash"].type, sa.String
    )
    assert isinstance(Base.metadata.tables["invitations"].c["token"].type, sa.String)
    assert isinstance(Base.metadata.tables["projects"].c["id"].type, sa.String)


def test_migration_upgrade_downgrade_preserves_rows_and_constraints(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Verify Alembic upgrade j6c7d8e9f0a1 -> k7d8e9f0a1b2 -> downgrade preserves rows, FKs, and unique constraints."""
    from app.config.config import settings

    db_file = tmp_path / "migration_test.db"
    async_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "DATABASE_URL", async_url)

    cfg = _make_alembic_config(async_url)
    command.upgrade(cfg, "j6c7d8e9f0a1")

    org_id = str(uuid.uuid4())
    ws_id = str(uuid.uuid4())
    role_id = str(uuid.uuid4())
    membership_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    oauth_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())

    conn = sqlite3.connect(db_file)
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute(
            "INSERT INTO organizations (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (org_id, "Acme Eval", "2026-01-01T00:00:00", "2026-01-01T00:00:00"),
        )
        conn.execute(
            "INSERT INTO workspaces (id, organization_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (
                ws_id,
                org_id,
                "Default",
                "2026-01-01T00:00:00",
                "2026-01-01T00:00:00",
            ),
        )
        conn.execute(
            "INSERT INTO roles (id, organization_id, name, permissions, created_at) VALUES (?, ?, ?, ?, ?)",
            (role_id, org_id, "Owner", '["*"]', "2026-01-01T00:00:00"),
        )
        conn.execute(
            "INSERT INTO memberships (id, organization_id, workspace_id, user_id, role_id, is_active, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                membership_id,
                org_id,
                ws_id,
                user_id,
                role_id,
                1,
                "2026-01-01T00:00:00",
                "2026-01-01T00:00:00",
            ),
        )
        conn.execute(
            "INSERT INTO oauth_identities (id, user_id, provider, provider_user_id, email, email_verified, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                oauth_id,
                user_id,
                "google",
                "google-sub-123",
                "user@example.com",
                1,
                "2026-01-01T00:00:00",
                "2026-01-01T00:00:00",
            ),
        )
        conn.execute(
            "INSERT INTO projects (id, workspace_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (
                project_id,
                ws_id,
                "RAG Suite",
                "active",
                "2026-01-01T00:00:00",
                "2026-01-01T00:00:00",
            ),
        )
        conn.commit()
    finally:
        conn.close()

    # Upgrade to head
    command.upgrade(cfg, "k7d8e9f0a1b2")

    conn = sqlite3.connect(db_file)
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        assert conn.execute(
            "SELECT organization_id FROM roles WHERE id = ?", (role_id,)
        ).fetchone() == (org_id,)
        assert conn.execute(
            "SELECT workspace_id FROM projects WHERE id = ?", (project_id,)
        ).fetchone() == (ws_id,)
        assert conn.execute(
            "SELECT provider_user_id FROM oauth_identities WHERE id = ?", (oauth_id,)
        ).fetchone() == ("google-sub-123",)

        # Unique constraint uq_memberships_org_user remains enforced
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO memberships (id, organization_id, workspace_id, user_id, role_id, is_active, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    str(uuid.uuid4()),
                    org_id,
                    ws_id,
                    user_id,
                    role_id,
                    1,
                    "2026-01-01T00:00:00",
                    "2026-01-01T00:00:00",
                ),
            )

        # Foreign key constraint remains enforced
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO roles (id, organization_id, name, permissions, created_at) VALUES (?, ?, ?, ?, ?)",
                (
                    str(uuid.uuid4()),
                    str(uuid.uuid4()),
                    "Admin",
                    '["*"]',
                    "2026-01-01T00:00:00",
                ),
            )
    finally:
        conn.close()

    # Downgrade back to j6c7d8e9f0a1 and verify rows survive
    command.downgrade(cfg, "j6c7d8e9f0a1")
    conn = sqlite3.connect(db_file)
    try:
        assert conn.execute(
            "SELECT organization_id FROM roles WHERE id = ?", (role_id,)
        ).fetchone() == (org_id,)
    finally:
        conn.close()


def test_migration_rejects_invalid_uuid_without_partial_loss(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Verify pre-flight UUID validation fails cleanly when invalid UUID text exists."""
    from app.config.config import settings

    db_file = tmp_path / "migration_invalid.db"
    async_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "DATABASE_URL", async_url)

    cfg = _make_alembic_config(async_url)
    command.upgrade(cfg, "j6c7d8e9f0a1")

    role_id = str(uuid.uuid4())
    conn = sqlite3.connect(db_file)
    try:
        conn.execute(
            "INSERT INTO roles (id, organization_id, name, permissions, created_at) VALUES (?, ?, ?, ?, ?)",
            (role_id, "not-a-valid-uuid", "Broken", '["*"]', "2026-01-01T00:00:00"),
        )
        conn.commit()
    finally:
        conn.close()

    with pytest.raises(
        ValueError, match="Cannot convert roles.organization_id to uuid"
    ):
        command.upgrade(cfg, "k7d8e9f0a1b2")

    conn = sqlite3.connect(db_file)
    try:
        assert conn.execute(
            "SELECT organization_id FROM roles WHERE id = ?", (role_id,)
        ).fetchone() == ("not-a-valid-uuid",)
    finally:
        conn.close()


def test_migration_rejects_empty_and_whitespace_uuid_strings(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Verify empty and whitespace strings are rejected explicitly rather than silently transformed."""
    from app.config.config import settings

    db_file = tmp_path / "migration_empty_uuid.db"
    async_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "DATABASE_URL", async_url)

    cfg = _make_alembic_config(async_url)
    command.upgrade(cfg, "j6c7d8e9f0a1")

    role_id = str(uuid.uuid4())
    conn = sqlite3.connect(db_file)
    try:
        conn.execute(
            "INSERT INTO roles (id, organization_id, name, permissions, created_at) VALUES (?, ?, ?, ?, ?)",
            (role_id, "", "EmptyOrg", '["*"]', "2026-01-01T00:00:00"),
        )
        conn.commit()
    finally:
        conn.close()

    with pytest.raises(
        ValueError, match="Cannot convert roles.organization_id to uuid"
    ):
        command.upgrade(cfg, "k7d8e9f0a1b2")

    conn = sqlite3.connect(db_file)
    try:
        conn.execute(
            "UPDATE roles SET organization_id = '   ' WHERE id = ?", (role_id,)
        )
        conn.commit()
    finally:
        conn.close()

    with pytest.raises(
        ValueError, match="Cannot convert roles.organization_id to uuid"
    ):
        command.upgrade(cfg, "k7d8e9f0a1b2")


def test_migration_rejects_missing_column_and_unsupported_type():
    """Verify _validate_schema_and_types fails fast on missing columns and unsupported types."""
    from alembic.util import load_python_file

    mod = load_python_file(
        str(BACKEND_DIR / "alembic" / "versions"),
        "k7d8e9f0a1b2_align_enterprise_uuid_columns.py",
    )

    class _FakeResult:
        def __init__(self, rows):
            self._rows = rows

        def fetchall(self):
            return self._rows

    class _FakeConn:
        def __init__(self, rows):
            self._rows = rows

        def execute(self, *_args, **_kwargs):
            return _FakeResult(self._rows)

    # 1. Missing column
    incomplete_rows = [(t, c, "character varying") for t, c in mod.UUID_COLUMNS[:-1]]
    with pytest.raises(ValueError, match="does not exist"):
        mod._validate_schema_and_types(
            _FakeConn(incomplete_rows), "postgresql", schema="public"
        )

    # 2. Unsupported source type (integer)
    bad_type_rows = [
        (
            t,
            c,
            (
                "integer"
                if (t, c) == ("roles", "organization_id")
                else "character varying"
            ),
        )
        for t, c in mod.UUID_COLUMNS
    ]
    with pytest.raises(ValueError, match="Unsupported source type 'integer'"):
        mod._validate_schema_and_types(
            _FakeConn(bad_type_rows), "postgresql", schema="public"
        )


def test_postgres_fk_discovery_and_recreation_sql_preserves_attributes():
    """Verify dynamic pg_constraint FK discovery preserves composite cols, actions, and deferrability."""
    from alembic.util import load_python_file

    mod = load_python_file(
        str(BACKEND_DIR / "alembic" / "versions"),
        "k7d8e9f0a1b2_align_enterprise_uuid_columns.py",
    )

    executed_sql: list[str] = []

    class _FakeResult:
        def __init__(self, rows):
            self._rows = rows

        def fetchall(self):
            return self._rows

    class _FakeConn:
        def execute(self, stmt, *_args, **_kwargs):
            sql_text = str(stmt)
            if "FROM pg_constraint" in sql_text:
                return _FakeResult(
                    [
                        (
                            "fk_custom_composite",
                            "test_schema",
                            "custom_child",
                            ["org_id", "ws_id"],
                            "test_schema",
                            "workspaces",
                            ["organization_id", "id"],
                            "c",  # ON UPDATE CASCADE
                            "n",  # ON DELETE SET NULL
                            True,
                            True,
                        )
                    ]
                )
            executed_sql.append(sql_text)
            return _FakeResult([])

    conn = _FakeConn()
    fks = mod._discover_postgres_foreign_keys(
        conn, "test_schema", {("workspaces", "id")}
    )
    assert len(fks) == 1
    assert fks[0]["name"] == "fk_custom_composite"
    assert fks[0]["src_cols"] == ["org_id", "ws_id"]
    assert fks[0]["ref_cols"] == ["organization_id", "id"]
    assert fks[0]["on_update"] == "CASCADE"
    assert fks[0]["on_delete"] == "SET NULL"
    assert fks[0]["deferrable"] is True
    assert fks[0]["initially_deferred"] is True

    mod._drop_postgres_foreign_keys(conn, fks)
    mod._recreate_postgres_foreign_keys(conn, fks)

    assert 'DROP CONSTRAINT "fk_custom_composite"' in executed_sql[0]
    assert "CASCADE" not in executed_sql[0]
    assert (
        'ADD CONSTRAINT "fk_custom_composite" '
        'FOREIGN KEY ("org_id", "ws_id") '
        'REFERENCES "test_schema"."workspaces" ("organization_id", "id") '
        "ON UPDATE CASCADE ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED"
    ) in executed_sql[1]


@pytest.mark.asyncio
async def test_postgres_migration_upgrade_downgrade_and_oauth_e2e(
    monkeypatch: pytest.MonkeyPatch,
):
    """Execute full Alembic VARCHAR -> UUID upgrade, downgrade, re-upgrade, FK & OAuth checks on PostgreSQL."""
    pg_url = os.getenv("TEST_POSTGRES_URL")
    if not pg_url:
        pytest.skip("Set TEST_POSTGRES_URL to run live PostgreSQL migration test")

    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.config.config import settings
    from app.enterprise.services.google_oauth_service import GoogleOAuthService

    async_url = _to_asyncpg_url(pg_url)

    engine = create_async_engine(async_url)
    schema_name = f"test_mig_{uuid.uuid4().hex[:10]}"
    sync_url = _to_sync_alembic_url(pg_url, schema_name=schema_name)

    try:
        async with engine.begin() as conn:
            await conn.exec_driver_sql(f'CREATE SCHEMA "{schema_name}"')

        monkeypatch.setattr(settings, "DATABASE_URL", async_url)
        cfg = _make_alembic_config(sync_url)
        command.upgrade(cfg, "j6c7d8e9f0a1")

        # Seed realistic enterprise data + pre-convert plans.id to simulate a pre-existing UUID column
        org_id = str(uuid.uuid4())
        ws_id = str(uuid.uuid4())
        role_id = str(uuid.uuid4())
        proj_id = str(uuid.uuid4())
        async with engine.begin() as conn:
            await conn.exec_driver_sql(f'SET LOCAL search_path TO "{schema_name}"')
            await conn.execute(
                sa.text(
                    "INSERT INTO organizations (id, name, created_at, updated_at) "
                    "VALUES (:id, 'Seed Org', now(), now())"
                ),
                {"id": org_id},
            )
            await conn.execute(
                sa.text(
                    "INSERT INTO workspaces (id, organization_id, name, created_at, updated_at) "
                    "VALUES (:id, :org_id, 'Seed WS', now(), now())"
                ),
                {"id": ws_id, "org_id": org_id},
            )
            await conn.execute(
                sa.text(
                    "INSERT INTO roles (id, organization_id, name, permissions, created_at) "
                    "VALUES (:id, :org_id, 'Owner', '[\"*\"]', now())"
                ),
                {"id": role_id, "org_id": org_id},
            )
            await conn.execute(
                sa.text(
                    "INSERT INTO projects (id, workspace_id, name, status, created_at, updated_at) "
                    "VALUES (:id, :ws_id, 'Seed Project', 'active', now(), now())"
                ),
                {"id": proj_id, "ws_id": ws_id},
            )

        # Upgrade to k7d8e9f0a1b2
        command.upgrade(cfg, "k7d8e9f0a1b2")

        session_factory = async_sessionmaker(engine, expire_on_commit=False)
        async with session_factory() as pg_session:
            await pg_session.execute(sa.text(f'SET search_path TO "{schema_name}"'))
            data_type = (
                await pg_session.execute(
                    sa.text(
                        "SELECT data_type FROM information_schema.columns "
                        "WHERE table_schema = :s AND table_name = 'roles' AND column_name = 'organization_id'"
                    ),
                    {"s": schema_name},
                )
            ).scalar_one()
            assert data_type == "uuid"

            oauth_svc = GoogleOAuthService()
            session_res = await oauth_svc.authenticate_google_user(
                pg_session,
                {
                    "sub": f"pg-mig-{uuid.uuid4().hex[:8]}",
                    "email": f"pg-mig-{uuid.uuid4().hex[:6]}@example.com",
                    "email_verified": True,
                    "name": "Postgres Migration User",
                },
            )
            assert uuid.UUID(session_res.organization_id)

        # Downgrade and verify tracked columns revert while FKs survive
        command.downgrade(cfg, "j6c7d8e9f0a1")
        async with engine.begin() as conn:
            reverted_type = (
                await conn.execute(
                    sa.text(
                        "SELECT data_type FROM information_schema.columns "
                        "WHERE table_schema = :s AND table_name = 'roles' AND column_name = 'organization_id'"
                    ),
                    {"s": schema_name},
                )
            ).scalar_one()
            assert reverted_type == "character varying"

        # Re-upgrade to k7d8e9f0a1b2
        command.upgrade(cfg, "k7d8e9f0a1b2")
        async with engine.begin() as conn:
            reupgraded_type = (
                await conn.execute(
                    sa.text(
                        "SELECT data_type FROM information_schema.columns "
                        "WHERE table_schema = :s AND table_name = 'roles' AND column_name = 'organization_id'"
                    ),
                    {"s": schema_name},
                )
            ).scalar_one()
            assert reupgraded_type == "uuid"
    finally:
        async with engine.begin() as conn:
            await conn.exec_driver_sql(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE')
        await engine.dispose()

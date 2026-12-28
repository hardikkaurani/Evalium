import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from tests.test_uuid_schema_migration import (
    BACKEND_DIR,
    _make_alembic_config,
    _sanitize_pg_error,
    _to_asyncpg_url,
    _to_sync_alembic_url,
)


def test_l8e9f0a1b2c3_is_head_and_aligns_with_models():
    import app.enterprise.models  # noqa: F401
    import app.models.evaluation  # noqa: F401
    import app.models.project  # noqa: F401
    from app.database.session import Base

    cfg = _make_alembic_config("sqlite:///:memory:")
    script_dir = ScriptDirectory.from_config(cfg)
    assert script_dir.get_heads() == ["l8e9f0a1b2c3"]

    rev = script_dir.get_revision("l8e9f0a1b2c3")
    assert rev is not None
    assert rev.down_revision == "k7d8e9f0a1b2"

    run_cost = Base.metadata.tables["evaluation_runs"].c["total_cost_usd"]
    assert isinstance(run_cost.type, sa.Float)
    assert run_cost.nullable is True

    pm_cost = Base.metadata.tables["provider_metadata"].c["cost_usd"]
    assert isinstance(pm_cost.type, sa.Float)
    assert pm_cost.nullable is True


def test_cost_columns_upgrade_downgrade_reupgrade_and_preserve_rows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    from app.config.config import settings

    db_file = tmp_path / "eval_cost_migration.db"
    db_url = f"sqlite:///{db_file}"
    monkeypatch.setattr(settings, "DATABASE_URL", db_url)

    cfg = _make_alembic_config(db_url)
    command.upgrade(cfg, "k7d8e9f0a1b2")

    engine = sa.create_engine(db_url)
    now = datetime.now(timezone.utc)
    proj_id = str(uuid.uuid4())
    eval_id = str(uuid.uuid4())
    run_id = str(uuid.uuid4())
    result_id = str(uuid.uuid4())
    pm_id = str(uuid.uuid4())

    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO projects (id, name, status, created_at, updated_at) "
                "VALUES (:id, :name, 'active', :ts, :ts)"
            ),
            {"id": proj_id, "name": "Cost Test Project", "ts": now},
        )
        conn.execute(
            sa.text(
                "INSERT INTO evaluations (id, project_id, name, created_at) "
                "VALUES (:id, :pid, :name, :ts)"
            ),
            {"id": eval_id, "pid": proj_id, "name": "Cost Test Eval", "ts": now},
        )
        conn.execute(
            sa.text(
                "INSERT INTO evaluation_runs "
                "(id, evaluation_id, status, judge, provider, configuration, total_cases, completed_cases, failed_cases) "
                "VALUES (:id, :eid, 'COMPLETED', 'reference', 'mock', '{}', 1, 1, 0)"
            ),
            {"id": run_id, "eid": eval_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO evaluation_results "
                "(id, run_id, input_prompt, model_output, status, score, passed, evaluated_at) "
                "VALUES (:id, :rid, 'hi', 'hello', 'COMPLETED', 1.0, 1, :ts)"
            ),
            {"id": result_id, "rid": run_id, "ts": now},
        )
        conn.execute(
            sa.text(
                "INSERT INTO provider_metadata (id, result_id, provider_name, model_name) "
                "VALUES (:id, :res_id, 'mock', 'mock-model')"
            ),
            {"id": pm_id, "res_id": result_id},
        )

    command.upgrade(cfg, "l8e9f0a1b2c3")

    insp = sa.inspect(engine)
    run_cols = {c["name"]: c for c in insp.get_columns("evaluation_runs")}
    pm_cols = {c["name"]: c for c in insp.get_columns("provider_metadata")}
    assert "total_cost_usd" in run_cols
    assert run_cols["total_cost_usd"]["nullable"] is True
    assert isinstance(run_cols["total_cost_usd"]["type"], sa.Float)
    assert "cost_usd" in pm_cols
    assert pm_cols["cost_usd"]["nullable"] is True
    assert isinstance(pm_cols["cost_usd"]["type"], sa.Float)

    with engine.connect() as conn:
        run_row = conn.execute(
            sa.text("SELECT id, total_cost_usd FROM evaluation_runs WHERE id = :id"),
            {"id": run_id},
        ).fetchone()
        assert run_row == (run_id, None)

        pm_row = conn.execute(
            sa.text("SELECT id, cost_usd FROM provider_metadata WHERE id = :id"),
            {"id": pm_id},
        ).fetchone()
        assert pm_row == (pm_id, None)

    command.downgrade(cfg, "k7d8e9f0a1b2")
    insp = sa.inspect(engine)
    assert "total_cost_usd" not in {
        c["name"] for c in insp.get_columns("evaluation_runs")
    }
    assert "cost_usd" not in {c["name"] for c in insp.get_columns("provider_metadata")}

    with engine.connect() as conn:
        assert (
            conn.execute(
                sa.text("SELECT COUNT(*) FROM evaluation_runs WHERE id = :id"),
                {"id": run_id},
            ).scalar()
            == 1
        )

    command.upgrade(cfg, "l8e9f0a1b2c3")
    insp = sa.inspect(engine)
    assert "total_cost_usd" in {c["name"] for c in insp.get_columns("evaluation_runs")}
    assert "cost_usd" in {c["name"] for c in insp.get_columns("provider_metadata")}
    engine.dispose()


def test_cost_columns_upgrade_is_idempotent_when_columns_already_exist(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    from alembic.util import load_python_file

    from app.config.config import settings

    db_file = tmp_path / "eval_cost_idempotent.db"
    db_url = f"sqlite:///{db_file}"
    monkeypatch.setattr(settings, "DATABASE_URL", db_url)

    cfg = _make_alembic_config(db_url)
    command.upgrade(cfg, "k7d8e9f0a1b2")

    engine = sa.create_engine(db_url)
    with engine.begin() as conn:
        conn.execute(
            sa.text("ALTER TABLE evaluation_runs ADD COLUMN total_cost_usd FLOAT")
        )

    # Upgrading when one column already exists must succeed and add the other
    command.upgrade(cfg, "l8e9f0a1b2c3")

    insp = sa.inspect(engine)
    assert "total_cost_usd" in {c["name"] for c in insp.get_columns("evaluation_runs")}
    assert "cost_usd" in {c["name"] for c in insp.get_columns("provider_metadata")}

    # Re-running upgrade logic when both columns already exist must remain a no-op
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    mod = load_python_file(
        str(BACKEND_DIR / "alembic" / "versions"),
        "l8e9f0a1b2c3_add_evaluation_cost_columns.py",
    )
    with engine.begin() as conn:
        ctx = MigrationContext.configure(conn)
        with Operations.context(ctx):
            mod.upgrade()

    engine.dispose()


@pytest.mark.asyncio
async def test_evaluation_pipeline_reference_mock_against_alembic_migrated_schema(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Regression test: Reference Judge + Mock Provider run against an Alembic-migrated DB."""
    from app.config.config import settings
    from app.evaluation.pipelines.pipeline import EvaluationPipeline
    from app.evaluation.schemas.evaluation import BatchEvaluationRequest, TestCaseInput
    from app.models.evaluation import EvaluationRun, ProviderMetadata
    from app.models.project import Project

    db_file = tmp_path / "eval_regression_alembic.db"
    sync_url = f"sqlite:///{db_file}"
    async_url = f"sqlite+aiosqlite:///{db_file}"
    monkeypatch.setattr(settings, "DATABASE_URL", sync_url)

    cfg = _make_alembic_config(sync_url)
    command.upgrade(cfg, "head")

    engine = create_async_engine(async_url)
    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    try:
        async with session_factory() as db:
            project = Project(id=str(uuid.uuid4()), name="Migrated Eval Project")
            db.add(project)
            await db.commit()

            request = BatchEvaluationRequest(
                project_id=project.id,
                evaluation_name="Reference Mock Regression",
                judge="reference",
                provider="mock",
                provider_model="mock-model",
                test_cases=[
                    TestCaseInput(
                        input_prompt="What is 2 + 2?",
                        model_output="4",
                        reference="4",
                    )
                ],
            )
            run = await EvaluationPipeline.run(db, request)
            assert run.status == "COMPLETED"
            assert run.completed_cases == 1

            # Verify explicit cost persistence on both EvaluationRun and ProviderMetadata
            run.total_cost_usd = 0.0025
            pm_rows = (await db.execute(sa.select(ProviderMetadata))).scalars().all()
            assert len(pm_rows) == 1
            pm_rows[0].cost_usd = 0.0025
            await db.commit()

            fetched_run = await db.get(EvaluationRun, run.id)
            assert fetched_run is not None
            assert fetched_run.total_cost_usd == pytest.approx(0.0025)
            fetched_pm = await db.get(ProviderMetadata, pm_rows[0].id)
            assert fetched_pm is not None
            assert fetched_pm.cost_usd == pytest.approx(0.0025)
    finally:
        await engine.dispose()


@pytest.mark.skipif(
    not os.getenv("TEST_POSTGRES_URL"),
    reason="TEST_POSTGRES_URL is not configured for live PostgreSQL integration tests.",
)
@pytest.mark.asyncio
async def test_postgres_evaluation_cost_columns_migration_and_persistence(
    monkeypatch: pytest.MonkeyPatch,
):
    from app.config.config import settings
    from app.models.evaluation import (
        Evaluation,
        EvaluationResult,
        EvaluationRun,
        ProviderMetadata,
    )
    from app.models.project import Project

    pg_url = os.environ["TEST_POSTGRES_URL"]
    schema_name = f"eval_cost_{uuid.uuid4().hex[:10]}"
    sync_url = _to_sync_alembic_url(pg_url, schema_name=schema_name)
    async_url = _to_asyncpg_url(pg_url)

    monkeypatch.setattr(settings, "DATABASE_URL", async_url)
    cfg = _make_alembic_config(sync_url)

    async_engine = create_async_engine(async_url)
    session_factory = async_sessionmaker(
        async_engine, class_=AsyncSession, expire_on_commit=False
    )

    try:
        try:
            async with async_engine.begin() as conn:
                await conn.exec_driver_sql(f'CREATE SCHEMA "{schema_name}"')
        except Exception as exc:
            pytest.fail(
                f"[asyncpg] Schema setup failed: {_sanitize_pg_error(exc, async_url)}"
            )

        try:
            command.upgrade(cfg, "head")
        except Exception as exc:
            pytest.fail(
                f"[psycopg2/alembic] Upgrade failed: {_sanitize_pg_error(exc, sync_url)}"
            )

        async with async_engine.connect() as conn:
            rows = (
                await conn.execute(
                    sa.text(
                        "SELECT table_name, column_name, data_type, is_nullable "
                        "FROM information_schema.columns "
                        "WHERE table_schema = :schema "
                        "AND ((table_name = 'evaluation_runs' AND column_name = 'total_cost_usd') "
                        "OR (table_name = 'provider_metadata' AND column_name = 'cost_usd')) "
                        "ORDER BY table_name"
                    ),
                    {"schema": schema_name},
                )
            ).fetchall()
        assert rows == [
            ("evaluation_runs", "total_cost_usd", "double precision", "YES"),
            ("provider_metadata", "cost_usd", "double precision", "YES"),
        ]

        async with session_factory() as db:
            await db.execute(sa.text(f'SET LOCAL search_path TO "{schema_name}"'))
            assert (
                await db.execute(sa.text("SELECT current_schema()"))
            ).scalar_one() == schema_name

            proj = Project(id=str(uuid.uuid4()), name="PG Cost Project")
            ev = Evaluation(
                id=str(uuid.uuid4()), project_id=proj.id, name="PG Cost Eval"
            )
            run = EvaluationRun(
                id=str(uuid.uuid4()),
                evaluation_id=ev.id,
                status="COMPLETED",
                judge="reference",
                provider="mock",
                provider_model="mock-model",
                total_cost_usd=0.0125,
            )
            res = EvaluationResult(
                id=str(uuid.uuid4()),
                run_id=run.id,
                input_prompt="prompt",
                model_output="output",
                status="COMPLETED",
                score=1.0,
                passed=True,
            )
            pm = ProviderMetadata(
                id=str(uuid.uuid4()),
                result_id=res.id,
                provider_name="mock",
                model_name="mock-model",
                cost_usd=0.0125,
            )
            db.add_all([proj, ev, run, res, pm])
            await db.commit()

            await db.execute(sa.text(f'SET LOCAL search_path TO "{schema_name}"'))
            fetched_run = await db.get(EvaluationRun, run.id)
            fetched_pm = await db.get(ProviderMetadata, pm.id)
            assert fetched_run is not None
            assert fetched_run.total_cost_usd == pytest.approx(0.0125)
            assert fetched_pm is not None
            assert fetched_pm.cost_usd == pytest.approx(0.0125)

        command.downgrade(cfg, "k7d8e9f0a1b2")
        command.upgrade(cfg, "l8e9f0a1b2c3")
    finally:
        try:
            async with async_engine.begin() as conn:
                await conn.exec_driver_sql(
                    f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'
                )
        finally:
            await async_engine.dispose()

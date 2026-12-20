import io
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select

from app.datasets.exceptions.exceptions import StorageException
from app.datasets.storage.local import LocalStorage, get_dataset_storage_dir
from app.models.dataset import Dataset, DatasetVersion, ImportJob


def test_local_storage_defaults_to_datasets(monkeypatch):
    monkeypatch.delenv("DATASET_STORAGE_DIR", raising=False)
    assert get_dataset_storage_dir() == "datasets"


def test_local_storage_rejects_empty_env_dir(monkeypatch):
    monkeypatch.setenv("DATASET_STORAGE_DIR", "   ")
    with pytest.raises(StorageException, match="DATASET_STORAGE_DIR cannot be empty"):
        LocalStorage()


def test_local_storage_creates_configured_directory(monkeypatch, tmp_path):
    target_dir = tmp_path / "nested" / "datasets"
    monkeypatch.setenv("DATASET_STORAGE_DIR", str(target_dir))

    storage = LocalStorage()
    assert storage.base_directory == str(target_dir)
    assert target_dir.is_dir()


def test_local_storage_makedirs_permission_error_raises_storage_exception(
    monkeypatch, tmp_path
):
    target_dir = tmp_path / "blocked"
    monkeypatch.setenv("DATASET_STORAGE_DIR", str(target_dir))

    with patch("os.makedirs", side_effect=PermissionError(13, "Permission denied")):
        with pytest.raises(
            StorageException, match="Failed to initialize local dataset storage"
        ):
            LocalStorage()


@pytest.mark.asyncio
async def test_local_storage_save_permission_error_and_path_traversal(tmp_path):
    storage = LocalStorage(base_directory=str(tmp_path / "store"))

    with pytest.raises(StorageException, match="escapes base directory"):
        await storage.save("../outside.csv", io.BytesIO(b"a,b\n1,2\n"))

    with patch("builtins.open", side_effect=PermissionError(13, "Permission denied")):
        with pytest.raises(StorageException, match="Failed to save file locally"):
            await storage.save("import_1.csv", io.BytesIO(b"a,b\n1,2\n"))


@pytest.mark.asyncio
async def test_dataset_import_and_download_use_configured_storage_dir(
    client, monkeypatch, tmp_path
):
    custom_dir = tmp_path / "ephemeral_datasets"
    monkeypatch.setenv("DATASET_STORAGE_DIR", str(custom_dir))

    proj_res = client.post("/api/v1/projects", json={"name": "Storage Config Project"})
    assert proj_res.status_code == 201
    project_id = proj_res.json()["data"]["id"]

    csv_data = b"prompt,candidate_output,reference_output\nHello?,Hi,Hi\n"
    resp = client.post(
        "/api/v1/datasets/import",
        data={
            "project_id": project_id,
            "dataset_name": "Configured Storage Dataset",
            "version_label": "v1",
        },
        files={"file": ("sample.csv", csv_data, "text/csv")},
    )
    assert resp.status_code == 202
    payload = resp.json()
    job_id = payload["job_id"]
    expected_file = custom_dir / f"import_{job_id}.csv"
    assert expected_file.is_file()

    dl_resp = client.get(f"/api/v1/datasets/download/import_{job_id}.csv")
    assert dl_resp.status_code == 200
    assert dl_resp.content == csv_data


def test_dataset_import_storage_init_permission_failure_leaves_no_partial_records(
    client, monkeypatch, tmp_path
):
    blocked_dir = tmp_path / "unwritable_datasets"
    monkeypatch.setenv("DATASET_STORAGE_DIR", str(blocked_dir))

    proj_res = client.post("/api/v1/projects", json={"name": "Permission Fail Project"})
    assert proj_res.status_code == 201
    project_id = proj_res.json()["data"]["id"]

    csv_data = b"prompt,candidate_output,reference_output\nQ,A,A\n"
    with patch("os.makedirs", side_effect=PermissionError(13, "Permission denied")):
        resp = client.post(
            "/api/v1/datasets/import",
            data={
                "project_id": project_id,
                "dataset_name": "Should Fail Cleanly",
                "version_label": "v1",
            },
            files={"file": ("fail.csv", csv_data, "text/csv")},
        )

    assert resp.status_code == 500
    err_msg = resp.json().get("detail") or resp.json().get("message", "")
    assert "Failed to initialize local dataset storage" in err_msg

    list_res = client.get(f"/api/v1/datasets/?project_id={project_id}")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 0
    assert not blocked_dir.exists()


@pytest.mark.asyncio
async def test_failed_import_after_save_rolls_back_dataset_and_deletes_orphaned_file(
    client, db_session, monkeypatch, tmp_path
):
    custom_dir = tmp_path / "cleanup_datasets"
    monkeypatch.setenv("DATASET_STORAGE_DIR", str(custom_dir))

    proj_res = client.post(
        "/api/v1/projects", json={"name": "Rollback Cleanup Project"}
    )
    assert proj_res.status_code == 201
    project_id = proj_res.json()["data"]["id"]

    csv_data = b"prompt,candidate_output,reference_output\nQ,A,A\n"
    with patch(
        "app.datasets.repositories.dataset.DatasetRepository.bulk_create_records",
        new=AsyncMock(side_effect=RuntimeError("Simulated record insert failure")),
    ):
        resp = client.post(
            "/api/v1/datasets/import",
            data={
                "project_id": project_id,
                "dataset_name": "Orphan Check Dataset",
                "version_label": "v1",
            },
            files={"file": ("orphan.csv", csv_data, "text/csv")},
        )

    assert resp.status_code == 500
    err_msg = resp.json().get("detail") or resp.json().get("message", "")
    assert "Simulated record insert failure" in err_msg

    db_session.expire_all()

    # No partial Dataset or DatasetVersion rows remain
    datasets = (
        (
            await db_session.execute(
                select(Dataset).where(Dataset.project_id == project_id)
            )
        )
        .scalars()
        .all()
    )
    assert datasets == []

    versions = (await db_session.execute(select(DatasetVersion))).scalars().all()
    assert versions == []

    # ImportJob is marked FAILED with no file_path and no orphaned file on disk
    jobs = (
        (
            await db_session.execute(
                select(ImportJob).where(ImportJob.project_id == project_id)
            )
        )
        .scalars()
        .all()
    )
    assert len(jobs) == 1
    assert jobs[0].status == "FAILED"
    assert jobs[0].file_path is None
    assert list(custom_dir.glob("import_*")) == []

import os
import shutil
from io import BytesIO
from typing import BinaryIO

from app.config.config import settings
from app.datasets.exceptions.exceptions import StorageException
from app.datasets.storage.base import BaseStorage


def get_dataset_storage_dir() -> str:
    """Returns the configured local dataset storage directory."""
    env_dir = os.getenv("DATASET_STORAGE_DIR")
    raw_dir = env_dir if env_dir is not None else settings.DATASET_STORAGE_DIR
    cleaned = raw_dir.strip()
    if not cleaned:
        raise StorageException(
            "DATASET_STORAGE_DIR cannot be empty. Provide a valid writable directory path."
        )
    return cleaned


class LocalStorage(BaseStorage):
    """Local filesystem implementation of the BaseStorage class."""

    def __init__(self, base_directory: str | None = None):
        resolved = (
            base_directory.strip()
            if base_directory is not None
            else get_dataset_storage_dir()
        )
        if not resolved:
            raise StorageException("LocalStorage base_directory cannot be empty.")
        self.base_directory = resolved
        try:
            os.makedirs(self.base_directory, exist_ok=True)
        except OSError as e:
            raise StorageException(
                f"Failed to initialize local dataset storage at '{self.base_directory}': {e}"
            ) from e

    def _resolve_path(self, file_path: str) -> str:
        base_real = os.path.realpath(self.base_directory)
        target_real = os.path.realpath(os.path.join(base_real, file_path))
        try:
            common = os.path.commonpath([base_real, target_real])
        except ValueError as e:
            raise StorageException(f"Invalid storage path '{file_path}': {e}") from e
        if common != base_real or target_real == base_real:
            raise StorageException(
                f"Invalid storage path '{file_path}': escapes base directory."
            )
        return target_real

    async def save(self, file_path: str, content: BinaryIO) -> str:
        full_path = self._resolve_path(file_path)
        try:
            os.makedirs(os.path.dirname(full_path), exist_ok=True)
            with open(full_path, "wb") as f:
                shutil.copyfileobj(content, f)
        except OSError as e:
            raise StorageException(
                f"Failed to save file locally at '{file_path}': {e}"
            ) from e
        except Exception as e:
            raise StorageException(
                f"Failed to save file locally at '{file_path}': {e}"
            ) from e

        return full_path

    async def read(self, file_path: str) -> BinaryIO:
        full_path = self._resolve_path(file_path)
        if not os.path.exists(full_path):
            raise StorageException(f"File not found locally at '{file_path}'")

        try:
            with open(full_path, "rb") as f:
                return BytesIO(f.read())
        except OSError as e:
            raise StorageException(
                f"Failed to read file locally at '{file_path}': {e}"
            ) from e
        except Exception as e:
            raise StorageException(
                f"Failed to read file locally at '{file_path}': {e}"
            ) from e

    async def delete(self, file_path: str) -> bool:
        full_path = self._resolve_path(file_path)
        if not os.path.exists(full_path):
            return False

        try:
            os.remove(full_path)
            return True
        except OSError as e:
            raise StorageException(
                f"Failed to delete file locally at '{file_path}': {e}"
            ) from e
        except Exception as e:
            raise StorageException(
                f"Failed to delete file locally at '{file_path}': {e}"
            ) from e

    def get_url(self, file_path: str) -> str:
        # Returns a relative path suitable for download endpoints
        return f"/api/v1/datasets/download/{file_path}"

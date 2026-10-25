import json
import os
from io import BytesIO
from pathlib import PurePosixPath

import dropbox
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

_ACCESS_TOKEN = os.environ["DROPBOX_ACCESS_TOKEN"]
_APP_KEY = os.environ["DROPBOX_APP_KEY"]
_APP_SECRET = os.environ["DROPBOX_APP_SECRET"]
_ROOT_FOLDER = os.environ.get("DROPBOX_SCOPED_FOLDER", "Nest Track")

_dbx = None


def _get_client() -> dropbox.Dropbox:
    global _dbx
    if _dbx is None:
        _dbx = dropbox.Dropbox(
            oauth2_access_token=_ACCESS_TOKEN,
            app_key=_APP_KEY,
            app_secret=_APP_SECRET,
        )
    return _dbx


def _path(rel: str) -> str:
    """Build an absolute Dropbox path under the root folder."""
    return f"/{_ROOT_FOLDER}/{rel}".rstrip("/")


def list_sequences() -> list[str]:
    """Return sorted sequence IDs (top-level folders, excluding _raw)."""
    dbx = _get_client()
    result = dbx.files_list_folder(_path(""))
    ids = []
    while True:
        for entry in result.entries:
            if isinstance(entry, dropbox.files.FolderMetadata):
                name = entry.name
                if not name.startswith("_"):
                    ids.append(name)
        if not result.has_more:
            break
        result = dbx.files_list_folder_continue(result.cursor)
    return sorted(ids)


def read_json(rel_path: str) -> dict:
    """Download and parse a JSON file from Dropbox."""
    dbx = _get_client()
    _, response = dbx.files_download(_path(rel_path))
    return json.loads(response.content)


def read_file(rel_path: str) -> bytes:
    """Download a raw file from Dropbox."""
    dbx = _get_client()
    _, response = dbx.files_download(_path(rel_path))
    return response.content


def write_json(rel_path: str, data: dict) -> str:
    """Upload a JSON file to Dropbox. Returns the Dropbox path."""
    dbx = _get_client()
    content = json.dumps(data, indent=2).encode("utf-8") + b"\n"
    meta = dbx.files_upload(
        content,
        _path(rel_path),
        mode=dropbox.files.WriteMode.overwrite,
    )
    return meta.path_display


def upload_file(rel_path: str, data: bytes, *, overwrite: bool = False) -> str:
    """Upload raw bytes to Dropbox. Returns the Dropbox path."""
    dbx = _get_client()
    mode = dropbox.files.WriteMode.overwrite if overwrite else dropbox.files.WriteMode.add
    meta = dbx.files_upload(data, _path(rel_path), mode=mode)
    return meta.path_display


def file_exists(rel_path: str) -> bool:
    """Check if a file exists on Dropbox."""
    dbx = _get_client()
    try:
        dbx.files_get_metadata(_path(rel_path))
        return True
    except dropbox.exceptions.ApiError as e:
        if e.error.is_path() and e.error.get_path().is_not_found():
            return False
        raise


def create_folder(rel_path: str) -> None:
    """Create a folder on Dropbox (no-op if it exists)."""
    dbx = _get_client()
    try:
        dbx.files_create_folder_v2(_path(rel_path))
    except dropbox.exceptions.ApiError as e:
        if e.error.is_path() and e.error.get_path().is_conflict():
            return
        raise

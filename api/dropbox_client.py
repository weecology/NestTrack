import json
import os
import time
from pathlib import Path

import dropbox
from dropbox.oauth import DropboxOAuth2Flow
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

_APP_KEY = os.environ["DROPBOX_APP_KEY"]
_APP_SECRET = os.environ["DROPBOX_APP_SECRET"]
_REDIRECT_URI = os.environ.get("DROPBOX_REDIRECT_URI", "http://localhost:5000/auth/dropbox/callback")
_ROOT = "/" + os.environ.get("DROPBOX_SCOPED_FOLDER", "Nest Track")
_TOKEN_FILE = Path(os.environ.get("DROPBOX_TOKEN_FILE") or Path(__file__).resolve().parent / ".dropbox_token")

_dbx = None


class NotConnected(Exception):
    pass


class NotFound(Exception):
    pass


def _is_not_found(e: dropbox.exceptions.ApiError) -> bool:
    return e.error.is_path() and e.error.get_path().is_not_found()


def _get_client() -> dropbox.Dropbox:
    global _dbx
    if _dbx is None:
        token = _TOKEN_FILE.read_text(encoding="utf-8").strip() if _TOKEN_FILE.is_file() else ""
        if not token:
            raise NotConnected()
        _dbx = dropbox.Dropbox(oauth2_refresh_token=token, app_key=_APP_KEY, app_secret=_APP_SECRET)
    return _dbx


def reset_client() -> None:
    global _dbx
    _dbx = None


def get_account() -> dict | None:
    """The connected account's name and email, or None if the token is missing or rejected."""
    try:
        account = _get_client().users_get_current_account()
    except (NotConnected, dropbox.exceptions.AuthError):
        reset_client()
        return None
    return {"name": account.name.display_name, "email": account.email}


def get_auth_flow(session) -> DropboxOAuth2Flow:
    return DropboxOAuth2Flow(
        consumer_key=_APP_KEY,
        consumer_secret=_APP_SECRET,
        redirect_uri=_REDIRECT_URI,
        session=session,
        csrf_token_session_key="dropbox-auth-csrf-token",
        token_access_type="offline",
    )


def finish_auth(session, query_params) -> None:
    result = get_auth_flow(session).finish(query_params)
    _TOKEN_FILE.write_text(result.refresh_token, encoding="utf-8")
    reset_client()


def disconnect() -> None:
    """Revoke the token with Dropbox and forget it locally."""
    try:
        _get_client().auth_token_revoke()
    except (NotConnected, dropbox.exceptions.AuthError):
        pass
    _TOKEN_FILE.unlink(missing_ok=True)
    reset_client()


def _path(rel: str) -> str:
    return f"{_ROOT}/{rel}" if rel else _ROOT


def list_sequences() -> list[str]:
    """Return sorted sequence IDs (top-level folders, excluding _raw)."""
    dbx = _get_client()
    result = dbx.files_list_folder(_ROOT)
    entries = list(result.entries)
    while result.has_more:
        result = dbx.files_list_folder_continue(result.cursor)
        entries.extend(result.entries)
    return sorted(
        e.name for e in entries
        if isinstance(e, dropbox.files.FolderMetadata) and not e.name.startswith("_")
    )


def list_files(rel_path: str) -> list[str]:
    """Return the names of the files in a folder, or [] if the folder doesn't exist."""
    dbx = _get_client()
    try:
        result = dbx.files_list_folder(_path(rel_path))
    except dropbox.exceptions.ApiError as e:
        if _is_not_found(e):
            return []
        raise
    entries = list(result.entries)
    while result.has_more:
        result = dbx.files_list_folder_continue(result.cursor)
        entries.extend(result.entries)
    return [e.name for e in entries if isinstance(e, dropbox.files.FileMetadata)]


def read_file(rel_path: str) -> bytes:
    """Download a raw file from Dropbox. Raises NotFound if it doesn't exist."""
    try:
        _, response = _get_client().files_download(_path(rel_path))
    except dropbox.exceptions.ApiError as e:
        if _is_not_found(e):
            raise NotFound(rel_path) from e
        raise
    return response.content


_LINK_TTL_SECONDS = 3.5 * 3600  # Dropbox temporary links expire after 4 hours.
_link_cache: dict[str, tuple[str, float]] = {}


def get_temporary_link(rel_path: str) -> str:
    """A direct download URL for the file, valid for a few hours. Raises NotFound if it doesn't exist.

    Cached so the same file keeps the same URL, which lets the browser cache the image.
    """
    cached = _link_cache.get(rel_path)
    if cached and cached[1] > time.monotonic():
        return cached[0]
    try:
        link = _get_client().files_get_temporary_link(_path(rel_path)).link
    except dropbox.exceptions.ApiError as e:
        if _is_not_found(e):
            raise NotFound(rel_path) from e
        raise
    _link_cache[rel_path] = (link, time.monotonic() + _LINK_TTL_SECONDS)
    return link


def read_json(rel_path: str) -> dict:
    return json.loads(read_file(rel_path))


def upload_file(rel_path: str, data: bytes) -> None:
    """Upload raw bytes to Dropbox, replacing any existing file."""
    _get_client().files_upload(data, _path(rel_path), mode=dropbox.files.WriteMode.overwrite)


def write_json(rel_path: str, data: dict) -> None:
    upload_file(rel_path, json.dumps(data, indent=2).encode("utf-8") + b"\n")


def file_exists(rel_path: str) -> bool:
    try:
        _get_client().files_get_metadata(_path(rel_path))
        return True
    except dropbox.exceptions.ApiError as e:
        if _is_not_found(e):
            return False
        raise


def create_folder(rel_path: str) -> None:
    """Create a folder on Dropbox (no-op if it exists)."""
    try:
        _get_client().files_create_folder_v2(_path(rel_path))
    except dropbox.exceptions.ApiError as e:
        if e.error.is_path() and e.error.get_path().is_conflict():
            return
        raise

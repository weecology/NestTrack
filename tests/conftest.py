from pathlib import Path

import pytest
import requests

with pytest.MonkeyPatch.context() as patch:
    patch.syspath_prepend(str(Path(__file__).resolve().parent.parent / "api"))
    patch.setenv("FLASK_SECRET_KEY", "test-secret-key")
    patch.setenv("DROPBOX_APP_KEY", "test-app-key")
    patch.setenv("DROPBOX_APP_SECRET", "test-app-secret")

    import app as api_app
    import dropbox_client


@pytest.fixture(autouse=True)
def annotations_dir(monkeypatch, tmp_path):
    directory = tmp_path / "annotations"
    monkeypatch.setattr(api_app, "ANNOTATIONS_DIR", directory)
    return directory


@pytest.fixture(autouse=True)
def isolate_dropbox_state(monkeypatch, tmp_path):
    monkeypatch.setattr(dropbox_client, "_TOKEN_FILE", tmp_path / ".dropbox_token")
    monkeypatch.setattr(dropbox_client, "_dbx", None)
    monkeypatch.setattr(dropbox_client, "_link_cache", {})


@pytest.fixture(autouse=True)
def prevent_network(monkeypatch):
    def blocked(*args, **kwargs):
        pytest.fail("Unexpected Dropbox or HTTP access: mock the storage helper")

    monkeypatch.setattr(dropbox_client, "_get_client", blocked)
    monkeypatch.setattr(requests.sessions.Session, "request", blocked)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setitem(api_app.app.config, "TESTING", True)

    with api_app.app.test_client() as test_client:
        yield test_client

import json
from unittest.mock import Mock

import pytest
from dropbox import auth, oauth
from dropbox.exceptions import AuthError

import app as api_app
from dropbox_client import NotConnected


@pytest.mark.parametrize(
    "account",
    [{"name": "Test User", "email": "test@example.com"}, None],
    ids=["connected", "disconnected"],
)
def test_dropbox_status(client, monkeypatch, account):
    get_account = Mock(return_value=account)
    monkeypatch.setattr(api_app, "get_account", get_account)

    response = client.get("/api/dropbox/status")

    assert response.status_code == 200
    assert response.json == {"connected": account is not None, "account": account}
    get_account.assert_called_once_with()


def test_dropbox_authorization_redirect(client, monkeypatch):
    url = "https://www.dropbox.com/oauth2/authorize?client_id=test-app"
    flow = Mock()
    flow.start.return_value = url

    def get_flow(session):
        session["dropbox-auth-csrf-token"] = "test-state"
        return flow

    get_auth_flow = Mock(side_effect=get_flow)
    monkeypatch.setattr(api_app, "get_auth_flow", get_auth_flow)

    response = client.get("/auth/dropbox")

    assert response.status_code == 302
    assert response.location == url
    get_auth_flow.assert_called_once()
    flow.start.assert_called_once_with()
    with client.session_transaction() as session:
        assert session["dropbox-auth-csrf-token"] == "test-state"


@pytest.mark.parametrize(
    "error_type",
    [
        None,
        oauth.BadRequestException,
        oauth.BadStateException,
        oauth.CsrfException,
        oauth.NotApprovedException,
        oauth.ProviderException,
    ],
    ids=["success", "bad-request", "bad-state", "csrf", "not-approved", "provider"],
)
def test_dropbox_callback(client, monkeypatch, error_type):
    with client.session_transaction() as session:
        session["dropbox-auth-csrf-token"] = "test-state"

    def finish(session, query_params):
        assert session["dropbox-auth-csrf-token"] == "test-state"
        assert dict(query_params) == {"code": "test-code", "state": "test-state"}
        if error_type is not None:
            raise error_type("test OAuth failure")

    finish_auth = Mock(side_effect=finish)
    monkeypatch.setattr(api_app, "finish_auth", finish_auth)

    response = client.get(
        "/auth/dropbox/callback", query_string={"code": "test-code", "state": "test-state"}
    )

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    page = response.get_data(as_text=True)
    if error_type is None:
        assert "Dropbox connected. You can close this window." in page
        assert json.dumps({"type": "dropbox-connected"}) in page
        assert "Dropbox authorization failed." not in page
    else:
        assert "Dropbox authorization failed." in page
        assert json.dumps({"type": "dropbox-error"}) in page
        assert "Dropbox connected. You can close this window." not in page
    assert json.dumps(api_app.FRONTEND_ORIGIN) in page
    finish_auth.assert_called_once()


def test_dropbox_disconnect(client, monkeypatch):
    disconnect = Mock()
    monkeypatch.setattr(api_app, "disconnect", disconnect)

    response = client.post("/auth/dropbox/disconnect")

    assert response.status_code == 204
    assert response.data == b""
    disconnect.assert_called_once_with()


@pytest.mark.parametrize("error_type", [NotConnected, AuthError])
@pytest.mark.parametrize(
    "method, url, helper_name, helper_args",
    [
        ("GET", "/api/sequences", "dbx_list_sequences", ()),
        ("GET", "/api/sequences/Joule_2026_7", "read_json", ("Joule_2026_7/sequence.json",)),
        (
            "GET", "/crops/Joule_2026_7/bird_1.jpg", "get_temporary_link",
            ("Joule_2026_7/crops/bird_1.jpg",),
        ),
        (
            "GET", "/api/sequences/Joule_2026_7/annotations", "read_json",
            ("Joule_2026_7/sequence.json",),
        ),
        (
            "POST", "/api/sequences/Joule_2026_7/annotations", "file_exists",
            ("Joule_2026_7/sequence.json",),
        ),
        (
            "POST", "/api/sequences/Joule_2026_7/annotations", "read_json",
            ("Joule_2026_7/sequence.json",),
        ),
    ],
    ids=["list", "sequence", "crop", "load-annotations", "save-exists", "save-read"],
)
def test_api_authentication_error(
    client, monkeypatch, annotations_dir, error_type, method, url, helper_name, helper_args
):
    if error_type is AuthError:
        error = AuthError("test-request", auth.AuthError.invalid_access_token)
    else:
        error = NotConnected()
    monkeypatch.setattr(api_app, "file_exists", Mock(return_value=True))
    helper = Mock(side_effect=error)
    monkeypatch.setattr(api_app, helper_name, helper)
    reset_client = Mock()
    monkeypatch.setattr(api_app, "reset_client", reset_client)

    response = client.open(url, method=method)

    assert response.status_code == 401
    assert response.json == {"error": "dropbox_not_connected"}
    helper.assert_called_once_with(*helper_args)
    reset_client.assert_called_once_with()
    assert not annotations_dir.exists()

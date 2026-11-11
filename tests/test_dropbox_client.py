from datetime import datetime
from unittest.mock import Mock, create_autospec

import dropbox
import pytest
import requests
from dropbox import auth, common, files, users, users_common
from dropbox.exceptions import ApiError, AuthError, RateLimitError

import dropbox_client as storage


@pytest.fixture
def sdk(monkeypatch):
    client = create_autospec(dropbox.Dropbox, instance=True, spec_set=True)
    monkeypatch.setattr(storage, "_get_client", Mock(return_value=client))
    monkeypatch.setattr(storage, "_dbx", client)
    monkeypatch.setattr(storage, "_ROOT", "/Test NestTrack")
    return client


@pytest.fixture
def metadata():
    return files.FileMetadata(
        name="bird_1.jpg",
        id="id:test-file",
        client_modified=datetime(2026, 11, 11),
        server_modified=datetime(2026, 11, 11),
        rev="0123456789abc",
        size=4,
    )


def test_get_account(sdk):
    sdk.users_get_current_account.return_value = users.FullAccount(
        account_id="dbid:" + "a" * 35,
        name=users.Name(
            given_name="Test", surname="User", familiar_name="Test",
            display_name="Test User", abbreviated_name="TU",
        ),
        email="test@example.com",
        email_verified=True,
        disabled=False,
        locale="en",
        referral_link="https://www.dropbox.com/referrals/test",
        is_paired=False,
        account_type=users_common.AccountType.basic,
        root_info=common.UserRootInfo(root_namespace_id="123", home_namespace_id="123"),
    )

    assert storage.get_account() == {"name": "Test User", "email": "test@example.com"}
    sdk.users_get_current_account.assert_called_once_with()
    assert storage._dbx is sdk


@pytest.mark.parametrize("problem", ["not-connected", "invalid-token"])
def test_get_account_unavailable(sdk, problem):
    if problem == "not-connected":
        storage._get_client.side_effect = storage.NotConnected()
    else:
        sdk.users_get_current_account.side_effect = AuthError(
            "test-request", auth.AuthError.invalid_access_token
        )

    assert storage.get_account() is None
    assert storage._dbx is None
    if problem == "not-connected":
        sdk.users_get_current_account.assert_not_called()
    else:
        sdk.users_get_current_account.assert_called_once_with()


@pytest.mark.parametrize("token_exists", [False, True])
@pytest.mark.parametrize("problem", [None, "not-connected", "invalid-token"])
def test_disconnect(sdk, token_exists, problem):
    token = storage._TOKEN_FILE
    if token_exists:
        token.write_text("test-refresh-token", encoding="utf-8")
    if problem == "not-connected":
        storage._get_client.side_effect = storage.NotConnected()
    elif problem == "invalid-token":
        sdk.auth_token_revoke.side_effect = AuthError(
            "test-request", auth.AuthError.invalid_access_token
        )

    assert storage.disconnect() is None

    assert not token.exists()
    assert storage._dbx is None
    if problem == "not-connected":
        sdk.auth_token_revoke.assert_not_called()
    else:
        sdk.auth_token_revoke.assert_called_once_with()


def test_read_file(sdk, metadata):
    response = requests.Response()
    response.status_code = 200
    response._content = b"jpeg"
    sdk.files_download.return_value = (metadata, response)

    assert storage.read_file("Joule_2026_7/crops/bird_1.jpg") == b"jpeg"
    sdk.files_download.assert_called_once_with("/Test NestTrack/Joule_2026_7/crops/bird_1.jpg")


def test_get_temporary_link(sdk, metadata):
    sdk.files_get_temporary_link.return_value = files.GetTemporaryLinkResult(
        metadata=metadata, link="https://example.com/bird_1.jpg"
    )

    assert storage.get_temporary_link("Joule_2026_7/crops/bird_1.jpg") == "https://example.com/bird_1.jpg"
    sdk.files_get_temporary_link.assert_called_once_with(
        "/Test NestTrack/Joule_2026_7/crops/bird_1.jpg"
    )


def test_file_exists(sdk, metadata):
    sdk.files_get_metadata.return_value = metadata

    assert storage.file_exists("Joule_2026_7/crops/bird_1.jpg") is True
    sdk.files_get_metadata.assert_called_once_with("/Test NestTrack/Joule_2026_7/crops/bird_1.jpg")


@pytest.mark.parametrize(
    "operation, sdk_method, error_type",
    [
        (storage.read_file, "files_download", files.DownloadError),
        (storage.get_temporary_link, "files_get_temporary_link", files.GetTemporaryLinkError),
        (storage.file_exists, "files_get_metadata", files.GetMetadataError),
    ],
    ids=["download", "temporary-link", "metadata"],
)
@pytest.mark.parametrize("lookup_error", [files.LookupError.not_found, files.LookupError.not_file])
def test_path_error_translation(sdk, operation, sdk_method, error_type, lookup_error):
    error = ApiError("test-request", error_type.path(lookup_error), None, None)
    method = getattr(sdk, sdk_method)
    method.side_effect = error
    path = "Joule_2026_7/crops/missing.jpg"

    if lookup_error.is_not_found():
        if operation is storage.file_exists:
            assert operation(path) is False
        else:
            with pytest.raises(storage.NotFound) as raised:
                operation(path)
            assert raised.value.args == (path,)
            assert raised.value.__cause__ is error
    else:
        with pytest.raises(ApiError) as raised:
            operation(path)
        assert raised.value is error
    method.assert_called_once_with(f"/Test NestTrack/{path}")
    assert storage._link_cache == {}


@pytest.mark.parametrize(
    "operation, sdk_method, error_type",
    [
        (storage.read_file, "files_download", files.DownloadError),
        (storage.get_temporary_link, "files_get_temporary_link", files.GetTemporaryLinkError),
    ],
    ids=["download", "temporary-link"],
)
def test_non_path_api_error_propagates(sdk, operation, sdk_method, error_type):
    error = ApiError("test-request", error_type.other, None, None)
    getattr(sdk, sdk_method).side_effect = error

    with pytest.raises(ApiError) as raised:
        operation("Joule_2026_7/crops/bird_1.jpg")

    assert raised.value is error


@pytest.mark.parametrize(
    "operation, sdk_method",
    [
        (storage.get_account, "users_get_current_account"),
        (storage.list_sequences, "files_list_folder"),
    ],
    ids=["account", "listing"],
)
def test_rate_limit_error_propagates(sdk, operation, sdk_method):
    error = RateLimitError("test-request", backoff=1)
    getattr(sdk, sdk_method).side_effect = error

    with pytest.raises(RateLimitError) as raised:
        operation()

    assert raised.value is error
    assert storage._dbx is sdk


def test_paginated_list_sequences(sdk, metadata):
    sdk.files_list_folder.return_value = files.ListFolderResult(
        entries=[files.FolderMetadata(name="Zebra_2026_2", id="id:zebra"), metadata],
        cursor="page-1", has_more=True,
    )
    sdk.files_list_folder_continue.side_effect = [
        files.ListFolderResult(
            entries=[
                files.FolderMetadata(name="_raw", id="id:raw"),
                files.FolderMetadata(name="Joule_2026_7", id="id:joule"),
            ],
            cursor="page-2", has_more=True,
        ),
        files.ListFolderResult(
            entries=[
                files.FolderMetadata(name="6thBridge_2023_10", id="id:bridge"),
                files.FolderMetadata(name="invalid", id="id:invalid"),
            ],
            cursor="page-3", has_more=False,
        ),
    ]

    assert storage.list_sequences() == [
        "6thBridge_2023_10", "Joule_2026_7", "Zebra_2026_2", "invalid",
    ]
    sdk.files_list_folder.assert_called_once_with("/Test NestTrack")
    assert [call.args for call in sdk.files_list_folder_continue.call_args_list] == [
        ("page-1",), ("page-2",),
    ]


@pytest.mark.parametrize("filtered_only", [False, True], ids=["empty", "filtered-only"])
def test_list_sequences_empty(sdk, metadata, filtered_only):
    entries = [metadata, files.FolderMetadata(name="_raw", id="id:raw")] if filtered_only else []
    sdk.files_list_folder.return_value = files.ListFolderResult(
        entries=entries, cursor="last-page", has_more=False
    )

    assert storage.list_sequences() == []
    sdk.files_list_folder.assert_called_once_with("/Test NestTrack")
    sdk.files_list_folder_continue.assert_not_called()

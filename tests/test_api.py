from unittest.mock import Mock

import pytest

import app as api_app
from dropbox_client import NotFound


def test_get_sequence(client, monkeypatch):
    sequence = {"sequence_id": "Joule_2026_7", "frames": []}
    read_json = Mock(return_value=sequence)
    monkeypatch.setattr(api_app, "read_json", read_json)

    response = client.get("/api/sequences/Joule_2026_7")

    assert response.status_code == 200
    assert response.json == sequence
    read_json.assert_called_once_with("Joule_2026_7/sequence.json")


@pytest.mark.parametrize("sequence_id", ["invalid", "Joule_26_7", "Joule_2026_x"])
def test_invalid_sequence_id(client, monkeypatch, sequence_id):
    read_json = Mock(side_effect=AssertionError("Invalid IDs must not access storage"))
    monkeypatch.setattr(api_app, "read_json", read_json)

    response = client.get(f"/api/sequences/{sequence_id}")

    assert response.status_code == 404
    read_json.assert_not_called()


def test_missing_sequence(client, monkeypatch):
    read_json = Mock(side_effect=NotFound("missing sequence"))
    monkeypatch.setattr(api_app, "read_json", read_json)

    response = client.get("/api/sequences/Joule_2026_999")

    assert response.status_code == 404
    read_json.assert_called_once_with("Joule_2026_999/sequence.json")


def test_mismatched_sequence_id(client, monkeypatch):
    read_json = Mock(return_value={"sequence_id": "Wrong_2026_7"})
    monkeypatch.setattr(api_app, "read_json", read_json)

    response = client.get("/api/sequences/Joule_2026_7")

    assert response.status_code == 404
    read_json.assert_called_once_with("Joule_2026_7/sequence.json")


@pytest.mark.parametrize(
    "stored_ids, expected",
    [
        (
            ["Joule_2026_7", "Zebra_2026_2", "_raw", "invalid"],
            ["Joule_2026_7", "Zebra_2026_2"],
        ),
        ([], []),
    ],
    ids=["valid-and-invalid-ids", "empty"],
)
def test_list_sequences(client, monkeypatch, stored_ids, expected):
    # The Dropbox helper supplies sorted IDs; this route filters invalid IDs.
    list_sequences = Mock(return_value=stored_ids)
    monkeypatch.setattr(api_app, "dbx_list_sequences", list_sequences)

    response = client.get("/api/sequences")

    assert response.status_code == 200
    assert response.json == expected
    list_sequences.assert_called_once_with()


@pytest.mark.parametrize("filename", ["bird_1.jpg", "Bird_1.jpg"])
def test_get_crop(client, monkeypatch, filename):
    get_link = Mock(return_value="https://example.com/test.jpg")
    monkeypatch.setattr(api_app, "get_temporary_link", get_link)

    response = client.get(f"/crops/Joule_2026_7/{filename}")

    assert response.status_code == 302
    assert response.location == "https://example.com/test.jpg"
    get_link.assert_called_once_with(f"Joule_2026_7/crops/{filename}")


@pytest.mark.parametrize(
    "url",
    [
        "/crops/invalid/bird_1.jpg",
        "/crops/Joule_2026_7/invalid.png",
        "/crops/Joule_2026_7/bird-1.jpg",
        "/crops/Joule_2026_7/..%2Fbird_1.jpg",
        "/crops/..%2FJoule_2026_7/bird_1.jpg",
    ],
)
def test_invalid_crop(client, monkeypatch, url):
    get_link = Mock(side_effect=AssertionError("Invalid crops must not access storage"))
    monkeypatch.setattr(api_app, "get_temporary_link", get_link)

    response = client.get(url)

    assert response.status_code == 404
    get_link.assert_not_called()


@pytest.mark.parametrize(
    "sequence_id, filename",
    [("Joule_2026_7", "missing.jpg"), ("Joule_2026_999", "bird_1.jpg")],
    ids=["missing-file", "missing-sequence-folder"],
)
def test_missing_crop(client, monkeypatch, sequence_id, filename):
    get_link = Mock(side_effect=NotFound("missing crop"))
    monkeypatch.setattr(api_app, "get_temporary_link", get_link)

    response = client.get(f"/crops/{sequence_id}/{filename}")

    assert response.status_code == 404
    get_link.assert_called_once_with(f"{sequence_id}/crops/{filename}")


def test_crop_case_sensitive(client, monkeypatch):
    def get_link(path):
        if path != "Joule_2026_7/crops/bird_1.jpg":
            raise NotFound(path)
        return "https://example.com/test.jpg"

    lookup = Mock(side_effect=get_link)
    monkeypatch.setattr(api_app, "get_temporary_link", lookup)

    response = client.get("/crops/Joule_2026_7/Bird_1.jpg")

    assert response.status_code == 404
    lookup.assert_called_once_with("Joule_2026_7/crops/Bird_1.jpg")

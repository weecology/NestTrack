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


SEQUENCE = {
    "sequence_id": "Joule_2026_7",
    "frames": [{"frame_index": 0, "predictions": [{"prediction_id": "pred-0-0"}]}],
}

SAVE = {
    "schema_version": "0.2.0",
    "sequence_id": "Joule_2026_7",
    "session": {
        "opened_at": "2026-11-15T19:00:00Z",
        "submitted_at": "2026-11-15T19:04:00Z",
        "pre_labels_shown": False,
    },
    "frames": [
        {
            "frame_index": 0,
            "annotations": [
                {
                    "annotation_id": "ann-0-0",
                    "track_id": None,
                    "from_prediction": "pred-0-0",
                    "action": "accepted",
                    "label": "bird",
                    "species": "Wood Stork",
                    "box_pct": {"x": 10, "y": 10, "width": 5, "height": 5},
                    "note": "",
                }
            ],
        }
    ],
}


def test_save_goes_to_dropbox(client, monkeypatch):
    monkeypatch.setattr(api_app, "file_exists", Mock(return_value=True))
    monkeypatch.setattr(api_app, "read_json", Mock(return_value=SEQUENCE))
    write_json = Mock()
    monkeypatch.setattr(api_app, "write_json", write_json)

    response = client.post("/api/sequences/Joule_2026_7/annotations", json=SAVE)

    assert response.status_code == 201
    name = response.json["saved"]
    assert api_app.SAVE_FILE.fullmatch(name)
    write_json.assert_called_once_with(f"Joule_2026_7/annotations/{name}", SAVE)


def test_bad_save_writes_nothing(client, monkeypatch):
    monkeypatch.setattr(api_app, "file_exists", Mock(return_value=True))
    monkeypatch.setattr(api_app, "read_json", Mock(return_value=SEQUENCE))
    write_json = Mock()
    monkeypatch.setattr(api_app, "write_json", write_json)

    response = client.post("/api/sequences/Joule_2026_7/annotations", json={**SAVE, "frames": None})

    assert response.status_code == 400
    write_json.assert_not_called()


@pytest.mark.parametrize(
    "changes",
    [
        {"label": []},
        {"action": {}},
        {"from_prediction": []},
        {"box_pct": {"x": float("nan"), "y": 10, "width": 5, "height": 5}},
    ],
    ids=["label-list", "action-object", "from-prediction-list", "nan-coordinate"],
)
def test_bad_box_writes_nothing(client, monkeypatch, changes):
    monkeypatch.setattr(api_app, "file_exists", Mock(return_value=True))
    monkeypatch.setattr(api_app, "read_json", Mock(return_value=SEQUENCE))
    write_json = Mock()
    monkeypatch.setattr(api_app, "write_json", write_json)
    box = {**SAVE["frames"][0]["annotations"][0], **changes}
    save = {**SAVE, "frames": [{"frame_index": 0, "annotations": [box]}]}

    response = client.post("/api/sequences/Joule_2026_7/annotations", json=save)

    assert response.status_code == 400
    write_json.assert_not_called()


def test_load_newest_save(client, monkeypatch):
    files = {
        "Joule_2026_7/sequence.json": SEQUENCE,
        "Joule_2026_7/annotations/20261115T190000000000Z.json": {"which": "older"},
        "Joule_2026_7/annotations/20261115T190400000000Z.json": {"which": "newest"},
    }
    monkeypatch.setattr(api_app, "read_json", lambda path: files[path])
    names = ["20261115T190400000000Z.json", "notes.txt", "20261115T190000000000Z.json"]
    list_files = Mock(return_value=names)
    monkeypatch.setattr(api_app, "list_files", list_files)

    response = client.get("/api/sequences/Joule_2026_7/annotations")

    assert response.status_code == 200
    assert response.json == {"which": "newest"}
    list_files.assert_called_once_with("Joule_2026_7/annotations")


def test_load_with_no_saves(client, monkeypatch):
    monkeypatch.setattr(api_app, "read_json", Mock(return_value=SEQUENCE))
    monkeypatch.setattr(api_app, "list_files", Mock(return_value=[]))

    response = client.get("/api/sequences/Joule_2026_7/annotations")

    assert response.status_code == 204

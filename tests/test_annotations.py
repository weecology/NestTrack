import copy
import json
from datetime import datetime, timezone
from unittest.mock import Mock, call

import pytest
from dropbox import files
from dropbox.exceptions import ApiError

import app as api_app
import dropbox_client
from dropbox_client import NotFound


URL = "/api/sequences/Joule_2026_7/annotations"
SEQUENCE_PATH = "Joule_2026_7/sequence.json"
SAVES_PATH = "Joule_2026_7/annotations"
MISSING = object()


@pytest.fixture(autouse=True)
def mock_annotation_storage(monkeypatch):
    sequence = {
        "sequence_id": "Joule_2026_7",
        "frames": [
            {"frame_index": 0, "predictions": [{"prediction_id": "pred-0"}]},
            {"frame_index": 1, "predictions": [{"prediction_id": "pred-1"}]},
        ],
    }
    monkeypatch.setattr(api_app, "read_json", Mock(return_value=sequence))
    monkeypatch.setattr(api_app, "file_exists", Mock(return_value=True))
    monkeypatch.setattr(api_app, "list_files", Mock(return_value=[]))
    monkeypatch.setattr(api_app, "write_json", Mock())


@pytest.fixture
def annotation():
    return {
        "schema_version": "0.2.0",
        "sequence_id": "Joule_2026_7",
        "session": {
            "opened_at": "2026-11-11T10:00:00Z",
            "submitted_at": "2026-11-11T10:05:00Z",
            "pre_labels_shown": True,
        },
        "frames": [{
            "frame_index": 0,
            "annotations": [{
                "annotation_id": "ann-0",
                "label": "bird",
                "action": "accepted",
                "from_prediction": "pred-0",
                "box_pct": {"x": 10, "y": 20, "width": 30, "height": 40},
            }],
        }],
    }


def saved_filename(response):
    assert response.status_code == 201
    filename = response.json["saved"]
    datetime.strptime(filename, "%Y%m%dT%H%M%S%fZ.json")
    return filename


def assert_saved(response, annotation):
    filename = saved_filename(response)
    api_app.write_json.assert_called_once_with(f"{SAVES_PATH}/{filename}", annotation)
    return filename


@pytest.mark.parametrize("action", ["accepted", "rejected", "added"])
@pytest.mark.parametrize("optional_fields", ["omitted", "null-track", "included"])
def test_save_annotations(client, annotation, action, optional_fields):
    box = annotation["frames"][0]["annotations"][0]
    box["action"] = action
    box["from_prediction"] = None if action == "added" else "pred-0"
    if optional_fields == "null-track":
        box["track_id"] = None
    elif optional_fields == "included":
        annotation["session"].update(annotator="Test User", pre_labels_shown=False)
        box.update(track_id="track-0", note="Reviewed", label="nest")

    response = client.post(URL, json=annotation)

    filename = assert_saved(response, annotation)
    api_app.file_exists.assert_called_once_with(SEQUENCE_PATH)
    api_app.read_json.assert_called_once_with(SEQUENCE_PATH)
    saved_path, saved_annotation = api_app.write_json.call_args.args
    api_app.list_files.return_value = [filename]
    api_app.read_json.side_effect = {
        SEQUENCE_PATH: api_app.read_json.return_value,
        saved_path: saved_annotation,
    }.__getitem__

    loaded = client.get(URL)

    assert loaded.status_code == 200
    assert loaded.json == annotation
    api_app.list_files.assert_called_once_with(SAVES_PATH)
    assert api_app.read_json.call_args_list == [
        call(SEQUENCE_PATH), call(SEQUENCE_PATH), call(saved_path),
    ]


@pytest.mark.parametrize(
    "coordinates",
    [
        {"x": 0, "y": 0, "width": 100, "height": 100},
        {"x": 90, "y": 80, "width": 10, "height": 20},
        {"x": 0.5, "y": 1.25, "width": 99.5, "height": 98.75},
        {"x": 0, "y": 0, "width": 100.0000005, "height": 100.0000005},
    ],
    ids=["whole-image", "bottom-right", "fractions", "rounding-tolerance"],
)
def test_save_boundary_coordinates(client, annotation, coordinates):
    annotation["frames"][0]["annotations"][0]["box_pct"] = coordinates

    response = client.post(URL, json=annotation)

    assert_saved(response, annotation)


@pytest.mark.parametrize("frames", [[], [{"frame_index": 0, "annotations": []}]])
def test_save_empty_annotations(client, annotation, frames):
    annotation["frames"] = frames

    response = client.post(URL, json=annotation)

    assert_saved(response, annotation)


def test_new_save_preserves_previous_save(client, monkeypatch, annotation):
    clock = Mock()
    clock.now.side_effect = [
        datetime(2026, 11, 11, 10, 5, tzinfo=timezone.utc),
        datetime(2026, 11, 11, 10, 10, tzinfo=timezone.utc),
    ]
    monkeypatch.setattr(api_app, "datetime", clock)
    newer = copy.deepcopy(annotation)
    newer["session"]["submitted_at"] = "2026-11-11T10:10:00Z"

    first = saved_filename(client.post(URL, json=annotation))
    second = saved_filename(client.post(URL, json=newer))

    assert (first, second) == ("20261111T100500000000Z.json", "20261111T101000000000Z.json")
    assert api_app.write_json.call_args_list == [
        call(f"{SAVES_PATH}/{first}", annotation),
        call(f"{SAVES_PATH}/{second}", newer),
    ]


def test_load_newest_annotations(client, annotation):
    older_name = "20261111T100000000000Z.json"
    newest_name = "20261111T101000000000Z.json"
    newest = copy.deepcopy(annotation)
    newest["session"]["submitted_at"] = "2026-11-11T10:10:00Z"
    api_app.list_files.return_value = [newest_name, "notes.txt", older_name, "z-invalid.json"]
    api_app.read_json.side_effect = {
        SEQUENCE_PATH: api_app.read_json.return_value,
        f"{SAVES_PATH}/{older_name}": annotation,
        f"{SAVES_PATH}/{newest_name}": newest,
    }.__getitem__

    response = client.get(URL)

    assert response.status_code == 200
    assert response.json == newest
    api_app.list_files.assert_called_once_with(SAVES_PATH)
    assert api_app.read_json.call_args_list == [
        call(SEQUENCE_PATH), call(f"{SAVES_PATH}/{newest_name}"),
    ]


@pytest.mark.parametrize("folder_exists", [False, True], ids=["no-folder", "empty-folder"])
def test_load_missing_annotations(client, monkeypatch, folder_exists):
    list_folder = Mock()
    if folder_exists:
        list_folder.return_value = files.ListFolderResult(entries=[], cursor="end", has_more=False)
    else:
        list_folder.side_effect = ApiError(
            "test-request", files.ListFolderError.path(files.LookupError.not_found), None, None
        )
    sdk = Mock(files_list_folder=list_folder)
    monkeypatch.setattr(dropbox_client, "_get_client", Mock(return_value=sdk))
    monkeypatch.setattr(dropbox_client, "_ROOT", "/Test NestTrack")
    monkeypatch.setattr(api_app, "list_files", dropbox_client.list_files)

    response = client.get(URL)

    assert response.status_code == 204
    assert response.data == b""
    list_folder.assert_called_once_with(f"/Test NestTrack/{SAVES_PATH}")
    api_app.read_json.assert_called_once_with(SEQUENCE_PATH)


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.parametrize("sequence_id", ["invalid", "Joule_26_7", "Joule_2026_x"])
def test_invalid_annotation_sequence_id(client, method, sequence_id):
    response = client.open(f"/api/sequences/{sequence_id}/annotations", method=method)

    assert response.status_code == 404
    api_app.file_exists.assert_not_called()
    api_app.read_json.assert_not_called()
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.parametrize("problem", ["missing", "mismatched"])
def test_annotation_sequence_unavailable(client, method, problem):
    if problem == "missing":
        api_app.read_json.side_effect = NotFound("missing sequence")
    else:
        api_app.read_json.return_value = {"sequence_id": "Other_2026_7"}

    response = client.open(URL, method=method)

    assert response.status_code == 404
    api_app.write_json.assert_not_called()


def test_save_missing_sequence_metadata(client, annotation):
    api_app.file_exists.return_value = False

    response = client.post(URL, json=annotation)

    assert response.status_code == 404
    api_app.read_json.assert_not_called()
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize(
    "path, value, message",
    [
        ((), None, "body must be a JSON object"),
        ((), [], "body must be a JSON object"),
        (("schema_version",), MISSING, "schema_version must be 0.2.0"),
        (("schema_version",), "wrong", "schema_version must be 0.2.0"),
        (("sequence_id",), "Other_2026_7", "sequence_id must match the url"),
        (("session",), None, "session must be an object"),
        (("session", "opened_at"), MISSING, "session.opened_at must be a timestamp string"),
        (("session", "opened_at"), "", "session.opened_at must be a timestamp string"),
        (("session", "opened_at"), 123, "session.opened_at must be a timestamp string"),
        (("session", "submitted_at"), MISSING, "session.submitted_at must be a timestamp string"),
        (("session", "submitted_at"), "", "session.submitted_at must be a timestamp string"),
        (("session", "submitted_at"), 123, "session.submitted_at must be a timestamp string"),
        (("session", "pre_labels_shown"), MISSING, "session.pre_labels_shown must be true or false"),
        (("session", "pre_labels_shown"), 1, "session.pre_labels_shown must be true or false"),
        (("session", "annotator"), None, "session.annotator must be a string"),
        (("frames",), None, "frames must be a list"),
        (("frames", 0), None, "each frame needs a frame_index that exists in the sequence"),
        (("frames", 0, "frame_index"), MISSING, "each frame needs a frame_index that exists in the sequence"),
        (("frames", 0, "frame_index"), True, "each frame needs a frame_index that exists in the sequence"),
        (("frames", 0, "frame_index"), 99, "each frame needs a frame_index that exists in the sequence"),
        (("frames", 0, "annotations"), None, "frame 0: annotations must be a list"),
    ],
)
def test_invalid_annotation_body(client, annotation, path, value, message):
    if not path:
        annotation = value
    else:
        target = annotation
        for key in path[:-1]:
            target = target[key]
        if value is MISSING:
            del target[path[-1]]
        else:
            target[path[-1]] = value

    response = client.post(URL, data=json.dumps(annotation), content_type="application/json")

    assert response.status_code == 400
    assert response.json == {"error": message}
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize("body", ["{", "", "not JSON"])
def test_malformed_annotation_json(client, body):
    response = client.post(URL, data=body, content_type="application/json")

    assert response.status_code == 400
    assert response.json == {"error": "body must be a JSON object"}
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize(
    "field, value, message",
    [
        ("annotation_id", MISSING, "annotation_id must be a non-empty string"),
        ("annotation_id", "", "annotation_id must be a non-empty string"),
        ("annotation_id", 1, "annotation_id must be a non-empty string"),
        ("label", "unknown", "ann-0: label must be bird or nest"),
        ("label", MISSING, "ann-0: label must be bird or nest"),
        ("action", "unknown", "ann-0: action must be accepted, rejected, or added"),
        ("action", MISSING, "ann-0: action must be accepted, rejected, or added"),
        ("from_prediction", None, "ann-0: from_prediction must be a prediction_id on this frame"),
        ("from_prediction", "pred-1", "ann-0: from_prediction must be a prediction_id on this frame"),
        ("track_id", "", "ann-0: track_id must be a non-empty string or null"),
        ("track_id", 1, "ann-0: track_id must be a non-empty string or null"),
        ("note", None, "ann-0: note must be a string"),
        ("box_pct", None, "ann-0: box_pct needs numbers for x, y, width, and height"),
    ],
)
def test_invalid_box(client, annotation, field, value, message):
    box = annotation["frames"][0]["annotations"][0]
    if value is MISSING:
        del box[field]
    else:
        box[field] = value

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": f"frame 0: {message}"}
    api_app.write_json.assert_not_called()


def test_annotation_box_must_be_object(client, annotation):
    annotation["frames"][0]["annotations"] = [None]

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": "frame 0: each annotation must be an object"}
    api_app.write_json.assert_not_called()


def test_added_box_cannot_reference_prediction(client, annotation):
    annotation["frames"][0]["annotations"][0]["action"] = "added"

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": "frame 0: ann-0: from_prediction must be null when action is added"}
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize("field", ["x", "y", "width", "height"])
@pytest.mark.parametrize("value", [MISSING, None, True, "10"])
def test_box_coordinates_require_numbers(client, annotation, field, value):
    coordinates = annotation["frames"][0]["annotations"][0]["box_pct"]
    if value is MISSING:
        del coordinates[field]
    else:
        coordinates[field] = value

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": "frame 0: ann-0: box_pct needs numbers for x, y, width, and height"}
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize(
    "field, value",
    [("x", -1), ("y", -1), ("width", 0), ("height", 0),
     ("width", -1), ("height", -1), ("width", 91), ("height", 81)],
)
def test_box_outside_image(client, annotation, field, value):
    annotation["frames"][0]["annotations"][0]["box_pct"][field] = value

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": "frame 0: ann-0: box_pct must sit inside the image, 0 to 100"}
    api_app.write_json.assert_not_called()


def test_duplicate_frame(client, annotation):
    annotation["frames"].append(copy.deepcopy(annotation["frames"][0]))

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    assert response.json == {"error": "frame_index 0 appears twice"}
    api_app.write_json.assert_not_called()


@pytest.mark.parametrize("across_frames", [False, True])
def test_duplicate_annotation_id(client, annotation, across_frames):
    box = copy.deepcopy(annotation["frames"][0]["annotations"][0])
    if across_frames:
        box["from_prediction"] = "pred-1"
        annotation["frames"].append({"frame_index": 1, "annotations": [box]})
    else:
        annotation["frames"][0]["annotations"].append(box)

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    frame_index = 1 if across_frames else 0
    assert response.json == {"error": f"frame {frame_index}: annotation_id ann-0 appears twice"}
    api_app.write_json.assert_not_called()


@pytest.mark.xfail(raises=TypeError, strict=True, reason="Validation uses unhashable JSON values in set lookups")
@pytest.mark.parametrize("field", ["label", "action", "from_prediction"])
@pytest.mark.parametrize("value", [[], {}])
def test_box_rejects_unhashable_values(client, annotation, field, value):
    annotation["frames"][0]["annotations"][0][field] = value

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    api_app.write_json.assert_not_called()


@pytest.mark.xfail(raises=AssertionError, strict=True, reason="Coordinate validation does not reject NaN")
@pytest.mark.parametrize("field", ["x", "y", "width", "height"])
def test_box_rejects_nan(client, annotation, field):
    annotation["frames"][0]["annotations"][0]["box_pct"][field] = float("nan")

    response = client.post(URL, json=annotation)

    assert response.status_code == 400
    api_app.write_json.assert_not_called()

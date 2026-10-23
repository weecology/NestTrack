import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, abort, send_from_directory, jsonify, request
from flask_cors import CORS # for local testing

# data/ and crops/ sit next to api/, one level up from this file. Building the
# paths from this file's location means the app runs from any working directory.
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CROPS_DIR = ROOT / "crops"
ANNOTATIONS_DIR = ROOT / "annotations"

# {site}_{year}_{sample_id}, e.g. Joule_2026_7. See "Sequence ids" in the README.
SEQUENCE_ID = re.compile(r"[A-Za-z0-9]+_[0-9]{4}_[0-9]+")
# One crop image, e.g. 6thBridge_02_17_2023__same_area.jpg. Letters, digits,
# and underscores only, so a name can never contain a slash or a dot-dot.
CROP_FILE = re.compile(r"[A-Za-z0-9_]+\.jpg")

app = Flask(__name__)
CORS(app) # for local testing

@app.get("/api/sequences")
def list_sequences():
    """Return a sorted JSON array of every sequence id in data/."""
    ids = sorted(
        p.stem
        for p in DATA_DIR.iterdir()
        if p.suffix == ".json" and p.is_file() and SEQUENCE_ID.fullmatch(p.stem)
    )
    return jsonify(ids)


def load_sequence(sequence_id):
    """Read data/<sequence_id>.json, or 404 when there is no such sequence."""
    # Check the shape before building a path, so a bad id never reaches disk.
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    path = DATA_DIR / f"{sequence_id}.json"
    if not path.is_file():
        abort(404)
    with path.open(encoding="utf-8") as f:
        sequence = json.load(f)
    # The filename and the id inside have to agree. This also catches
    # case-insensitive filesystems, where joule_2026_7 would find the file.
    if sequence.get("sequence_id") != sequence_id:
        abort(404)
    return sequence


@app.get("/api/sequences/<sequence_id>")
def get_sequence(sequence_id):
    return load_sequence(sequence_id)


# What a save looks like. See "Saved annotations" in the README.
ANNOTATION_SCHEMA = "0.2.0"
LABELS = {"bird", "nest"}
ACTIONS = {"accepted", "rejected", "added"}


def box_error(box, prediction_ids, seen_ids):
    """Say what is wrong with one saved box, or return None when it is fine."""
    if not isinstance(box, dict):
        return "each annotation must be an object"
    box_id = box.get("annotation_id")
    if not isinstance(box_id, str) or not box_id:
        return "annotation_id must be a non-empty string"
    if box_id in seen_ids:
        return f"annotation_id {box_id} appears twice"
    seen_ids.add(box_id)
    if box.get("label") not in LABELS:
        return f"{box_id}: label must be bird or nest"
    if box.get("action") not in ACTIONS:
        return f"{box_id}: action must be accepted, rejected, or added"
    source = box.get("from_prediction")
    if box["action"] == "added":
        if source is not None:
            return f"{box_id}: from_prediction must be null when action is added"
    elif source not in prediction_ids:
        return f"{box_id}: from_prediction must be a prediction_id on this frame"
    track = box.get("track_id")
    if track is not None and (not isinstance(track, str) or not track):
        return f"{box_id}: track_id must be a non-empty string or null"
    if not isinstance(box.get("note", ""), str):
        return f"{box_id}: note must be a string"
    pct = box.get("box_pct")
    if not isinstance(pct, dict) or any(
        not isinstance(pct.get(k), (int, float)) or isinstance(pct.get(k), bool)
        for k in ("x", "y", "width", "height")
    ):
        return f"{box_id}: box_pct needs numbers for x, y, width, and height"
    # A hair over 100 is float rounding, not a box off the image.
    if (pct["width"] <= 0 or pct["height"] <= 0 or pct["x"] < 0 or pct["y"] < 0
            or pct["x"] + pct["width"] > 100.000001 or pct["y"] + pct["height"] > 100.000001):
        return f"{box_id}: box_pct must sit inside the image, 0 to 100"
    return None


def annotation_error(body, sequence):
    """Say what is wrong with a save, or return None when it fits the shape."""
    if not isinstance(body, dict):
        return "body must be a JSON object"
    if body.get("schema_version") != ANNOTATION_SCHEMA:
        return f"schema_version must be {ANNOTATION_SCHEMA}"
    if body.get("sequence_id") != sequence["sequence_id"]:
        return "sequence_id must match the url"
    session = body.get("session")
    if not isinstance(session, dict):
        return "session must be an object"
    for key in ("opened_at", "submitted_at"):
        if not isinstance(session.get(key), str) or not session[key]:
            return f"session.{key} must be a timestamp string"
    if not isinstance(session.get("pre_labels_shown"), bool):
        return "session.pre_labels_shown must be true or false"
    if "annotator" in session and not isinstance(session["annotator"], str):
        return "session.annotator must be a string"
    frames = body.get("frames")
    if not isinstance(frames, list):
        return "frames must be a list"
    # Which model boxes exist on each frame, so a save can only point at real ones.
    predictions = {
        frame["frame_index"]: {p["prediction_id"] for p in frame.get("predictions", [])}
        for frame in sequence["frames"]
    }
    seen_frames = set()
    seen_ids = set()
    for frame in frames:
        index = frame.get("frame_index") if isinstance(frame, dict) else None
        if type(index) is not int or index not in predictions:
            return "each frame needs a frame_index that exists in the sequence"
        if index in seen_frames:
            return f"frame_index {index} appears twice"
        seen_frames.add(index)
        if not isinstance(frame.get("annotations"), list):
            return f"frame {index}: annotations must be a list"
        for box in frame["annotations"]:
            error = box_error(box, predictions[index], seen_ids)
            if error:
                return f"frame {index}: {error}"
    return None


@app.get("/api/sequences/<sequence_id>/annotations")
def latest_annotations(sequence_id):
    """Return the newest save for this sequence, or 204 when nobody has saved one."""
    load_sequence(sequence_id)
    sequence_dir = ANNOTATIONS_DIR / sequence_id
    # Files are named by UTC timestamp, so sorting the names sorts by time.
    saves = sorted(sequence_dir.glob("*.json")) if sequence_dir.is_dir() else []
    if not saves:
        return "", 204
    with saves[-1].open(encoding="utf-8") as f:
        return json.load(f)


@app.post("/api/sequences/<sequence_id>/annotations")
def save_annotations(sequence_id):
    sequence = load_sequence(sequence_id)
    annotation = request.get_json(silent=True)
    error = annotation_error(annotation, sequence)
    if error:
        return jsonify({"error": error}), 400

    sequence_dir = ANNOTATIONS_DIR / sequence_id
    sequence_dir.mkdir(parents=True, exist_ok=True)

    while True:
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        path = sequence_dir / f"{timestamp}.json"

        try:
            f = path.open("x", encoding="utf-8")
        except FileExistsError:
            continue

        with f:
            json.dump(annotation, f, indent=2)
            f.write("\n")

        break

    return jsonify({"saved": path.name}), 201


@app.get("/crops/<sequence_id>/<filename>")
def get_crop(sequence_id, filename):
    # Same idea as above: reject anything oddly shaped before touching disk.
    # send_from_directory then refuses any path that escapes the folder, and
    # handles caching, so a browser only downloads each frame once.
    if not SEQUENCE_ID.fullmatch(sequence_id) or not CROP_FILE.fullmatch(filename):
        abort(404)
    # The URL has to match the folder and file names exactly, the same way
    # the sequence route does. Windows and macOS would otherwise serve
    # 6thbridge_2023_10 while Linux gave a 404. Listing the two folders is
    # the only check that behaves the same everywhere, and they are small.
    folder = CROPS_DIR / sequence_id
    if not (folder.is_dir() and sequence_id in os.listdir(CROPS_DIR)
            and filename in os.listdir(folder)):
        abort(404)
    return send_from_directory(folder, filename, mimetype="image/jpeg", max_age=86400)

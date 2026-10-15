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


@app.get("/api/sequences/<sequence_id>")
def get_sequence(sequence_id):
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


@app.post("/api/sequences/<sequence_id>/annotations")
def save_annotations(sequence_id):
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    sequence_path = DATA_DIR / f"{sequence_id}.json"
    if not sequence_path.is_file():
        abort(404)
    with sequence_path.open(encoding="utf-8") as f:
        sequence = json.load(f)
    if sequence.get("sequence_id") != sequence_id:
        abort(404)
    annotation = request.get_json(silent=True)
    if not isinstance(annotation, dict):
        abort(400)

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

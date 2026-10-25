import re
from datetime import datetime, timezone
from io import BytesIO

from flask import Flask, abort, jsonify, request, send_file
from flask_cors import CORS

from dropbox_client import (
    list_sequences as dbx_list_sequences,
    read_json,
    read_file,
    write_json,
    file_exists,
)

SEQUENCE_ID = re.compile(r"[A-Za-z0-9]+_[0-9]{4}_[0-9]+")
CROP_FILE = re.compile(r"[A-Za-z0-9_]+\.jpg")

app = Flask(__name__)
CORS(app)


@app.get("/api/sequences")
def list_sequences():
    """Return a sorted JSON array of every sequence id on Dropbox."""
    ids = [
        sid for sid in dbx_list_sequences()
        if SEQUENCE_ID.fullmatch(sid)
    ]
    return jsonify(ids)


@app.get("/api/sequences/<sequence_id>")
def get_sequence(sequence_id):
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    try:
        sequence = read_json(f"{sequence_id}/sequence.json")
    except Exception:
        abort(404)
    if sequence.get("sequence_id") != sequence_id:
        abort(404)
    return jsonify(sequence)


@app.post("/api/sequences/<sequence_id>/annotations")
def save_annotations(sequence_id):
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    if not file_exists(f"{sequence_id}/sequence.json"):
        abort(404)
    annotation = request.get_json(silent=True)
    if not isinstance(annotation, dict):
        abort(400)

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    rel_path = f"{sequence_id}/annotations/{timestamp}.json"
    write_json(rel_path, annotation)
    return jsonify({"saved": f"{timestamp}.json"}), 201


@app.get("/crops/<sequence_id>/<filename>")
def get_crop(sequence_id, filename):
    if not SEQUENCE_ID.fullmatch(sequence_id) or not CROP_FILE.fullmatch(filename):
        abort(404)
    try:
        data = read_file(f"{sequence_id}/crops/{filename}")
    except Exception:
        abort(404)
    return send_file(BytesIO(data), mimetype="image/jpeg", max_age=86400)

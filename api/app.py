import json
import re
from pathlib import Path

from flask import Flask, abort, jsonify

# data/ sits next to api/, one level up from this file. Building the path
# from this file's location means the app runs from any working directory.
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# {site}_{year}_{sample_id}, e.g. Joule_2026_7. See "Sequence ids" in the README.
SEQUENCE_ID = re.compile(r"[A-Za-z0-9]+_[0-9]{4}_[0-9]+")

app = Flask(__name__)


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

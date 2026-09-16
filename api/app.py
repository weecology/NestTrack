import json
from pathlib import Path

from flask import Flask, abort

# data/ sits next to api/, one level up from this file. Building the path
# from this file's location means the app runs from any working directory.
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

app = Flask(__name__)


@app.get("/api/sequences/<sequence_id>")
def get_sequence(sequence_id):
    path = DATA_DIR / f"{sequence_id}.json"
    if not path.is_file():
        abort(404)
    with path.open(encoding="utf-8") as f:
        return json.load(f)

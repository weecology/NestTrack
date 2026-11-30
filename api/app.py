import hmac
import json
import math
import os
import re
from datetime import datetime, timezone
from pathlib import Path

import dropbox
from dropbox import oauth
from flask import Flask, abort, jsonify, redirect, request, send_from_directory, session
from flask_cors import CORS
from werkzeug.exceptions import NotFound as HTTPNotFound

from dropbox_client import (
    NotConnected,
    NotFound,
    list_sequences as dbx_list_sequences,
    list_files,
    read_json,
    get_temporary_link,
    reset_client,
    write_json,
    file_exists,
    get_account,
    get_auth_flow,
    finish_auth,
    disconnect,
)
from naming import ANNOTATOR_RULE, CROP_FILE, SEQUENCE_ID, annotator_slug

FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")

# The built React app. One process serves the page and the API together, so in
# production the browser talks to the same origin and there's no second server.
BUILD_DIR = Path(__file__).resolve().parent.parent / "react" / "build" / "client"

# A single shared password in front of everything. Empty means no gate, which is
# how dev runs; set NESTTRACK_PASSWORD on the server to turn it on.
APP_PASSWORD = os.environ.get("NESTTRACK_PASSWORD", "")


def env_flag(name):
    """True only for an explicit on value, so SECURE_COOKIES=0 reads as off, not on."""
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")

# Saves live on Dropbox at <sequence_id>/annotations/<timestamp>_<name>.json.
# The name part is whose save it is, cleaned by annotator_slug. A save with no
# name on it is just <timestamp>.json, which is what every save was before
# names were added. Group 1 is the name.
SAVE_FILE = re.compile(r"\d{8}T\d{12}Z(?:_([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*))?\.json")

app = Flask(__name__)
# Signs the session cookie that carries the OAuth CSRF token between /auth/dropbox and the callback,
# and remembers that the browser got past the password.
app.secret_key = os.environ["FLASK_SECRET_KEY"]
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    # Set SECURE_COOKIES=1 on the server when it's behind https.
    SESSION_COOKIE_SECURE=env_flag("SECURE_COOKIES"),
)
CORS(app, origins=[FRONTEND_ORIGIN])

# A plain login page. No accounts, just the one shared password from NESTTRACK_PASSWORD.
LOGIN_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NestTrack</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:#141418; color:#f1f1f4; font-family:system-ui, sans-serif; }
  form { display:flex; flex-direction:column; gap:12px; width:260px; }
  h1 { font-size:18px; margin:0 0 4px; font-weight:600; }
  input { padding:10px; border-radius:6px; border:1px solid #30303a; background:#1c1c22;
          color:#f1f1f4; font-size:14px; }
  button { padding:10px; border-radius:6px; border:0; background:#0061fe; color:#fff;
           font-size:14px; font-weight:600; cursor:pointer; }
  .err { color:#f08080; font-size:13px; margin:0; }
</style>
</head>
<body>
<form method="post" action="/login">
  <h1>NestTrack</h1>
  <!--error-->
  <input type="password" name="password" placeholder="Password" autofocus required>
  <button type="submit">Enter</button>
</form>
</body>
</html>"""


@app.before_request
def require_login():
    """Keep everything behind the shared password once it's set."""
    if not APP_PASSWORD or session.get("authed"):
        return None
    if request.path in ("/login", "/healthz"):
        return None
    # fetch() calls get a status it can read; page loads get sent to the login form.
    if request.path.startswith(("/api/", "/auth/", "/crops/")):
        return jsonify({"error": "not_logged_in"}), 401
    return redirect("/login")


@app.get("/login")
def login_form():
    return LOGIN_PAGE


@app.post("/login")
def login_submit():
    # compare_digest so a wrong guess can't be timed character by character.
    # Compare the bytes: compare_digest raises TypeError on a non-ASCII str, so a
    # password with an accent would otherwise 500 instead of logging in.
    guess = request.form.get("password", "").encode("utf-8")
    if APP_PASSWORD and hmac.compare_digest(guess, APP_PASSWORD.encode("utf-8")):
        session["authed"] = True
        return redirect("/")
    return LOGIN_PAGE.replace("<!--error-->", '<p class="err">Wrong password.</p>'), 401


@app.get("/healthz")
def healthz():
    """A tiny no-auth check so the server can be monitored."""
    return "ok", 200

CALLBACK_PAGE = """<!doctype html>
<p>{text}</p>
<script>
  if (window.opener) {{
    window.opener.postMessage({message}, {origin});
    window.close();
  }}
</script>"""


@app.errorhandler(NotConnected)
@app.errorhandler(dropbox.exceptions.AuthError)
def dropbox_not_connected(_e):
    reset_client()
    return jsonify({"error": "dropbox_not_connected"}), 401


@app.errorhandler(NotFound)
def dropbox_not_found(_e):
    return HTTPNotFound()


@app.get("/api/dropbox/status")
def dropbox_status():
    account = get_account()
    return jsonify({"connected": account is not None, "account": account})


@app.get("/auth/dropbox")
def auth_dropbox():
    return redirect(get_auth_flow(session).start())


@app.get("/auth/dropbox/callback")
def auth_dropbox_callback():
    try:
        finish_auth(session, request.args)
        ok = True
    except (oauth.BadRequestException, oauth.BadStateException, oauth.CsrfException,
            oauth.NotApprovedException, oauth.ProviderException):
        ok = False
    # Tell the window that opened this popup, then close. Without an opener
    # (link opened directly) the text is what the user sees.
    return CALLBACK_PAGE.format(
        text="Dropbox connected. You can close this window." if ok else "Dropbox authorization failed.",
        message=json.dumps({"type": "dropbox-connected" if ok else "dropbox-error"}),
        origin=json.dumps(FRONTEND_ORIGIN),
    )


@app.post("/auth/dropbox/disconnect")
def auth_dropbox_disconnect():
    disconnect()
    return "", 204


@app.get("/api/sequences")
def list_sequences():
    """Return a sorted JSON array of every sequence id on Dropbox."""
    return jsonify([sid for sid in dbx_list_sequences() if SEQUENCE_ID.fullmatch(sid)])


@app.get("/api/sequences/<sequence_id>")
def load_sequence(sequence_id):
    """Read data/<sequence_id>.json, or 404 when there is no such sequence."""
    # Check the shape before building a path, so a bad id never reaches disk.
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    sequence = read_json(f"{sequence_id}/sequence.json")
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


def is_number(value):
    """True for a real number. Python reads NaN and Infinity out of JSON, and counts True as an int."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return not isinstance(value, float) or math.isfinite(value)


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
    # Each of these has to be a string before the set lookup. Looking up a list
    # or an object in a set raises a TypeError, which would be a 500, not a 400.
    label = box.get("label")
    if not isinstance(label, str) or label not in LABELS:
        return f"{box_id}: label must be bird or nest"
    action = box.get("action")
    if not isinstance(action, str) or action not in ACTIONS:
        return f"{box_id}: action must be accepted, rejected, or added"
    source = box.get("from_prediction")
    if action == "added":
        if source is not None:
            return f"{box_id}: from_prediction must be null when action is added"
    elif not isinstance(source, str) or source not in prediction_ids:
        return f"{box_id}: from_prediction must be a prediction_id on this frame"
    track = box.get("track_id")
    if track is not None and (not isinstance(track, str) or not track):
        return f"{box_id}: track_id must be a non-empty string or null"
    if not isinstance(box.get("note", ""), str):
        return f"{box_id}: note must be a string"
    pct = box.get("box_pct")
    if not isinstance(pct, dict) or not all(is_number(pct.get(k)) for k in ("x", "y", "width", "height")):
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
    if "annotator" in session:
        if not isinstance(session["annotator"], str):
            return "session.annotator must be a string"
        # The name ends up in the file name, so it has to clean to something.
        if annotator_slug(session["annotator"]) is None:
            return f"session.annotator {ANNOTATOR_RULE}"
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
        # One verdict per model box. Two would say it's a bird and not a bird,
        # or count the same bird twice when scoring.
        answered = set()
        for box in frame["annotations"]:
            error = box_error(box, predictions[index], seen_ids)
            if error:
                return f"frame {index}: {error}"
            source = box["from_prediction"]
            if source is not None:
                if source in answered:
                    return f"frame {index}: {box['annotation_id']}: {source} already has a verdict in this save"
                answered.add(source)
    return None


def saves_in(file_names, annotator=None):
    """Pick the save files out of a folder listing, oldest first.

    With an annotator (already cleaned by annotator_slug), only that person's
    saves. Files are named by UTC timestamp, so sorting the names sorts by time.
    """
    saves = []
    for name in file_names:
        match = SAVE_FILE.fullmatch(name)
        if not match:
            continue
        # Dropbox keeps whatever capitals a hand-renamed file has, so compare in lowercase.
        owner = (match.group(1) or "").lower()
        if annotator is None or owner == annotator:
            saves.append(name)
    return sorted(saves)


@app.get("/api/sequences/<sequence_id>/annotations")
def latest_annotations(sequence_id):
    """Return the newest save for this sequence, or 204 when there is none.

    With ?annotator=<name>, only that person's saves count, so two people on
    the same spot each get their own work back. Without it, the newest save
    from anyone.
    """
    annotator = None
    if "annotator" in request.args:
        annotator = annotator_slug(request.args["annotator"])
        if annotator is None:
            return jsonify({"error": f"annotator {ANNOTATOR_RULE}"}), 400
    load_sequence(sequence_id)
    saves = saves_in(list_files(f"{sequence_id}/annotations"), annotator)
    if not saves:
        return "", 204
    return read_json(f"{sequence_id}/annotations/{saves[-1]}")


@app.get("/api/sequences/<sequence_id>/annotators")
def list_annotators(sequence_id):
    """Return the names that have saves on this sequence, sorted.

    The app shows these when a spot has no save under your name, which is how
    a misspelled name gets noticed. Saves with no name on them are left out.

    This is one folder listing and nothing else, so a sequence with no saves
    and a sequence that doesn't exist both give an empty list.
    """
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    names = set()
    for name in list_files(f"{sequence_id}/annotations"):
        match = SAVE_FILE.fullmatch(name)
        if match and match.group(1):
            names.add(match.group(1).lower())
    return jsonify(sorted(names))


@app.post("/api/sequences/<sequence_id>/annotations")
def save_annotations(sequence_id):
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    if not file_exists(f"{sequence_id}/sequence.json"):
        abort(404)
    sequence = load_sequence(sequence_id)
    annotation = request.get_json(silent=True)
    error = annotation_error(annotation, sequence)
    if error:
        return jsonify({"error": error}), 400

    # Each save is a new file next to the sequence's crops, so older saves stay.
    # The annotator's name goes in the file name too, so finding one person's
    # newest save takes a folder listing, not a download of every file.
    name = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    annotator = annotator_slug(annotation["session"].get("annotator"))
    if annotator:
        name += f"_{annotator}"
    name += ".json"
    write_json(f"{sequence_id}/annotations/{name}", annotation)
    return jsonify({"saved": name}), 201


@app.get("/crops/<sequence_id>/<filename>")
def get_crop(sequence_id, filename):
    if not SEQUENCE_ID.fullmatch(sequence_id) or not CROP_FILE.fullmatch(filename):
        abort(404)
    # The browser downloads the image straight from Dropbox; Flask only hands out the link.
    return redirect(get_temporary_link(f"{sequence_id}/crops/{filename}"))


# Everything below serves the built React app. These come last so the API routes
# above win; this only catches the page itself and its static files.
@app.get("/")
def index():
    return send_from_directory(BUILD_DIR, "index.html")


@app.get("/<path:path>")
def spa(path):
    # An API path that matched no route above is a real 404, not the app shell.
    if path.startswith(("api/", "auth/", "crops/")):
        abort(404)
    # A real built file (JavaScript, CSS, the icon) is served as-is; anything else
    # is a client-side route, so hand back index.html and let the app render it.
    if (BUILD_DIR / path).is_file():
        return send_from_directory(BUILD_DIR, path)
    return send_from_directory(BUILD_DIR, "index.html")

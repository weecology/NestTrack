import json
import os
from datetime import datetime, timezone

import dropbox
from dropbox import oauth
from flask import Flask, abort, jsonify, redirect, request, session
from flask_cors import CORS
from werkzeug.exceptions import NotFound as HTTPNotFound

from dropbox_client import (
    NotConnected,
    NotFound,
    list_sequences as dbx_list_sequences,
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
from naming import CROP_FILE, SEQUENCE_ID

FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")

app = Flask(__name__)
# Signs the session cookie that carries the OAuth CSRF token between /auth/dropbox and the callback.
app.secret_key = os.environ["FLASK_SECRET_KEY"]
CORS(app, origins=[FRONTEND_ORIGIN])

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
def get_sequence(sequence_id):
    if not SEQUENCE_ID.fullmatch(sequence_id):
        abort(404)
    sequence = read_json(f"{sequence_id}/sequence.json")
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
    write_json(f"{sequence_id}/annotations/{timestamp}.json", annotation)
    return jsonify({"saved": f"{timestamp}.json"}), 201


@app.get("/crops/<sequence_id>/<filename>")
def get_crop(sequence_id, filename):
    if not SEQUENCE_ID.fullmatch(sequence_id) or not CROP_FILE.fullmatch(filename):
        abort(404)
    # The browser downloads the image straight from Dropbox; Flask only hands out the link.
    return redirect(get_temporary_link(f"{sequence_id}/crops/{filename}"))

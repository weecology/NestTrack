"""Run NestTrack as one process in production.

Serves the built React page and the API together through waitress. Settings come
from the environment (see api/.env.example). Start it with:

    python serve.py

Development still uses the Flask dev server plus the Vite dev server; this file is
only for the server.
"""
import os
import sys

from werkzeug.middleware.proxy_fix import ProxyFix

from app import app, env_flag

# Behind nginx or Apache, trust the proxy's forwarded headers so redirects and the
# Dropbox callback use the real https address. Set TRUST_PROXY=1 in that case.
if env_flag("TRUST_PROXY"):
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)


def _check_config():
    """Don't serve wide open. The password gate and the signed login cookie only
    protect anything when these two are set, so refuse to start without them."""
    problems = []
    if not os.environ.get("NESTTRACK_PASSWORD"):
        problems.append("NESTTRACK_PASSWORD is empty, so the app would run with no password.")
    if os.environ.get("FLASK_SECRET_KEY", "") in ("", "change_me"):
        problems.append('FLASK_SECRET_KEY is missing or still "change_me", so a login could be forged.')
    if problems:
        print("Refusing to start:", file=sys.stderr)
        for p in problems:
            print(f"  - {p}", file=sys.stderr)
        print('Set them in api/.env. Make a key with: '
              'python -c "import secrets; print(secrets.token_hex(32))"', file=sys.stderr)
        raise SystemExit(1)


def main():
    _check_config()
    from waitress import serve

    serve(
        app,
        host=os.environ.get("HOST", "0.0.0.0"),
        port=int(os.environ.get("PORT", "8000")),
        threads=int(os.environ.get("THREADS", "8")),
    )


if __name__ == "__main__":
    main()

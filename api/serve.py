"""Run NestTrack as one process in production.

Serves the built React page and the API together through waitress. Settings come
from the environment (see api/.env.example). Start it with:

    python serve.py

Development still uses the Flask dev server plus the Vite dev server; this file is
only for the server.
"""
import os

from werkzeug.middleware.proxy_fix import ProxyFix

from app import app

# Behind nginx or Apache, trust the proxy's forwarded headers so redirects and the
# Dropbox callback use the real https address. Set TRUST_PROXY=1 in that case.
if os.environ.get("TRUST_PROXY"):
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)


def main():
    from waitress import serve

    serve(
        app,
        host=os.environ.get("HOST", "0.0.0.0"),
        port=int(os.environ.get("PORT", "8000")),
        threads=int(os.environ.get("THREADS", "8")),
    )


if __name__ == "__main__":
    main()

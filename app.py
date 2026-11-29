import json
import os
import time
from collections import defaultdict, deque

from flask import Flask, jsonify, render_template, request

import db
import translate as tr
import websearch

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024          # JSON requests only; no uploads reach the server

CACHE_TTL = int(float(os.environ.get("CACHE_TTL_HOURS", "24")) * 3600)
RATE_LIMIT = int(os.environ.get("RATE_LIMIT_PER_MIN", "20"))

db.init_db()

_hits = defaultdict(deque)


def rate_limited(bucket):
    """Simple per-IP limit so the lookup features cannot be hammered."""
    key = (bucket, request.remote_addr)
    now = time.time()
    q = _hits[key]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return True
    q.append(now)
    return False


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/services")
def services():
    path = os.path.join(os.path.dirname(__file__), "data", "services.json")
    with open(path, encoding="utf-8") as f:
        return jsonify(json.load(f))


@app.route("/api/ask", methods=["POST"])
def ask():
    """Look a question up on the internet (official sites first)."""
    data = request.get_json(silent=True) or {}
    q = str(data.get("q", "")).strip()[:300]
    context = str(data.get("context", "")).strip()[:100]
    lang = "en" if data.get("lang") == "en" else "hi"

    if len(q) < 3:
        return jsonify(ok=False, error="empty"), 400
    if rate_limited("ask"):
        return jsonify(ok=False, error="busy"), 429

    key = db.make_key(lang, q, context)
    cached = db.cache_get(key, CACHE_TTL)
    if cached:
        cached["cached"] = True
        return jsonify(cached)

    try:
        result = websearch.answer_question(q, lang, context)
    except Exception:
        app.logger.exception("lookup failed")
        return jsonify(ok=False, error="server"), 500

    if result.get("ok"):
        db.cache_set(key, result)
    return jsonify(result)


@app.route("/api/translate", methods=["POST"])
def translate_route():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", ""))
    target = data.get("target", "auto")
    if target not in ("auto", "hi", "en"):
        target = "auto"

    if not text.strip():
        return jsonify(ok=False, error="empty"), 400
    if rate_limited("translate"):
        return jsonify(ok=False, error="busy"), 429

    try:
        result = tr.translate_text(text, target=target)
    except Exception:
        app.logger.exception("translation failed")
        return jsonify(ok=False, error="server"), 500
    return jsonify(result), (200 if result.get("ok") else 502)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 3000)), debug=False)

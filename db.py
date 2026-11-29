"""Tiny SQLite cache for web-lookup answers.

Only the question text and the answer that was found online are stored.
No names, IP addresses or scanned-document text are ever saved.
"""
import hashlib
import json
import os
import sqlite3
import time
from contextlib import closing


def db_path():
    # Read the env var on every call so tests can point to a temp file.
    return os.environ.get(
        "JANAVANI_DB",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "janavani.db"),
    )


def _connect():
    return sqlite3.connect(db_path(), timeout=5)


def init_db():
    with closing(_connect()) as con:
        con.execute(
            """CREATE TABLE IF NOT EXISTS answer_cache (
                   key     TEXT PRIMARY KEY,
                   payload TEXT NOT NULL,
                   created REAL NOT NULL
               )"""
        )
        con.commit()


def make_key(*parts):
    text = "|".join(" ".join(str(p).lower().split()) for p in parts)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def cache_get(key, max_age_seconds):
    try:
        with closing(_connect()) as con:
            row = con.execute(
                "SELECT payload, created FROM answer_cache WHERE key = ?", (key,)
            ).fetchone()
    except sqlite3.Error:
        return None
    if not row:
        return None
    payload, created = row
    if time.time() - created > max_age_seconds:
        return None
    try:
        return json.loads(payload)
    except ValueError:
        return None


def cache_set(key, payload):
    try:
        with closing(_connect()) as con:
            con.execute(
                "INSERT OR REPLACE INTO answer_cache (key, payload, created) VALUES (?, ?, ?)",
                (key, json.dumps(payload, ensure_ascii=False), time.time()),
            )
            con.commit()
    except sqlite3.Error:
        pass  # the cache is only an optimisation


def cache_purge(max_age_seconds):
    try:
        with closing(_connect()) as con:
            con.execute(
                "DELETE FROM answer_cache WHERE created < ?", (time.time() - max_age_seconds,)
            )
            con.commit()
    except sqlite3.Error:
        pass

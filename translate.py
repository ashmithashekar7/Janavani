"""Hindi <-> English machine translation without any paid API key.

Providers (tried in this order when TRANSLATE_PROVIDER=auto):
  1. deep-translator  (unofficial Google Translate web endpoint, no key)
  2. MyMemory         (official free API, small daily limit)

For production use, replace this with a paid translation API.
"""
import os
import re

import requests

DEVANAGARI = re.compile(r"[\u0900-\u097F]")
MAX_CHARS = 6000          # longer text is cut (the caller is told)
GOOGLE_CHUNK = 4500
MYMEMORY_CHUNK = 450


def detect_lang(text):
    """'hi' if the text is mostly Devanagari, otherwise 'en'."""
    letters = [ch for ch in text if ch.isalpha()]
    if not letters:
        return "en"
    dev = sum(1 for ch in letters if DEVANAGARI.match(ch))
    return "hi" if dev / len(letters) > 0.3 else "en"


def chunk_text(text, limit):
    """Split text into blocks of at most `limit` characters, keeping line breaks."""
    blocks, current = [], ""

    def flush():
        nonlocal current
        if current:
            blocks.append(current)
            current = ""

    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        # a very long single line is cut at spaces
        while len(line) > limit:
            cut = line.rfind(" ", 0, limit)
            if cut <= 0:
                cut = limit
            flush()
            blocks.append(line[:cut].strip())
            line = line[cut:].strip()
        if len(current) + len(line) + 1 > limit:
            flush()
        current = f"{current}\n{line}" if current else line
    flush()
    return blocks


def _google(text, source, target):
    from deep_translator import GoogleTranslator  # imported lazily: optional package

    out = []
    for block in chunk_text(text, GOOGLE_CHUNK):
        out.append(GoogleTranslator(source=source, target=target).translate(block) or "")
    return "\n".join(out)


def _mymemory(text, source, target):
    if source == "auto":
        source = detect_lang(text)
    params = {"langpair": f"{source}|{target}"}
    email = os.environ.get("MYMEMORY_EMAIL")
    if email:
        params["de"] = email
    out = []
    for block in chunk_text(text, MYMEMORY_CHUNK):
        r = requests.get(
            "https://api.mymemory.translated.net/get",
            params={**params, "q": block},
            timeout=10,
            headers={"User-Agent": "JanavaniBot/1.0"},
        )
        data = r.json()
        if str(data.get("responseStatus")) != "200":
            raise RuntimeError(data.get("responseDetails") or "MyMemory error")
        out.append(data["responseData"]["translatedText"])
    return "\n".join(out)


def _providers():
    choice = os.environ.get("TRANSLATE_PROVIDER", "auto").lower()
    if choice == "mymemory":
        return [("mymemory", _mymemory)]
    if choice == "google":
        return [("google", _google)]
    return [("google", _google), ("mymemory", _mymemory)]


def translate_text(text, target="auto", source="auto"):
    """Translate `text`.

    target: 'hi', 'en' or 'auto' (auto = the opposite of the detected language)
    Returns {ok, text, source, target, provider, truncated} or {ok: False, error}.
    """
    text = (text or "").strip()
    if not text:
        return {"ok": False, "error": "empty"}

    truncated = len(text) > MAX_CHARS
    text = text[:MAX_CHARS]

    detected = detect_lang(text) if source == "auto" else source
    if target not in ("hi", "en"):
        target = "en" if detected == "hi" else "hi"
    if detected == target:
        return {"ok": True, "text": text, "source": detected, "target": target,
                "provider": "none", "truncated": truncated}

    last_error = None
    for name, fn in _providers():
        try:
            result = fn(text, detected, target)
            if result and result.strip():
                return {"ok": True, "text": result.strip(), "source": detected,
                        "target": target, "provider": name, "truncated": truncated}
        except Exception as exc:  # network, quota, package missing ...
            last_error = f"{name}: {exc}"
    return {"ok": False, "error": "unavailable", "detail": last_error}

"""Live lookup of government-service information from the internet.

How an answer is made (no paid API key, no AI model):
  1. If the question is Hindi, translate it to English for searching.
  2. Search the web (DuckDuckGo via the `ddgs` package) for official sites
     first (*.gov.in, *.nic.in and a few authorised portals such as the PAN
     service providers).
  3. Download the top official pages politely (robots.txt respected, size and
     time limits, private/internal addresses blocked).
  4. Pick the sentences that best match the question (extractive summary).
  5. Translate the result into the language the user is using.

Everything returned is labelled as internet information that must be
confirmed on the official portal. Nothing here submits any application.
"""
import ipaddress
import logging
import re
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from urllib import robotparser
from urllib.parse import quote, urljoin, urlparse

import requests
from bs4 import BeautifulSoup

import translate as tr

log = logging.getLogger("janavani.web")

USER_AGENT = ("JanavaniBot/1.0 (civic-help project; reads public government pages; "
              "respects robots.txt)")
OFFICIAL_SUFFIXES = (".gov.in", ".nic.in")
OFFICIAL_EXTRA = ("proteantech.in", "protean-tinpan.com", "utiitsl.com", "nsdl.com")

MAX_PAGE_BYTES = 1_500_000
FETCH_TIMEOUT = (4, 8)      # connect, read (seconds)
TOTAL_BUDGET = 22           # seconds for the whole lookup
MAX_ANSWER_CHARS = 900

STOP_WORDS = {
    "how", "what", "when", "where", "which", "who", "why", "the", "and", "for", "with",
    "can", "get", "make", "apply", "want", "need", "please", "tell", "about", "does",
    "from", "this", "that", "are", "you", "your", "india", "indian", "online", "official",
    "process", "latest", "information", "info", "details", "kaise", "kya", "hai", "mujhe",
}
# Words that usually appear in useful "how to apply" sentences.
BOOST_WORDS = (
    "apply", "application", "register", "registration", "document", "required", "eligib",
    "portal", "submit", "upload", "visit", "login", "fee", "free", "form", "verify",
    "otp", "aadhaar", "certificate", "days", "download", "office", "csc",
)


class SearchUnavailable(Exception):
    """The search engine could not be reached or refused the request."""


# --------------------------------------------------------------------------
# Safety helpers
# --------------------------------------------------------------------------
def is_official(url):
    host = (urlparse(url).hostname or "").lower()
    if not host:
        return False
    if any(host.endswith(s) or host == s[1:] for s in OFFICIAL_SUFFIXES):
        return True
    return any(host == h or host.endswith("." + h) for h in OFFICIAL_EXTRA)


def _host_is_public(host):
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return False
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            return False
        if (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
                or ip.is_multicast or ip.is_unspecified):
            return False
    return True


def is_safe_url(url):
    """Only public http(s) addresses may be fetched (blocks localhost / LAN / metadata IPs)."""
    try:
        p = urlparse(url)
    except ValueError:
        return False
    return p.scheme in ("http", "https") and bool(p.hostname) and _host_is_public(p.hostname)


_robots_cache = {}


def allowed_by_robots(url):
    p = urlparse(url)
    origin = f"{p.scheme}://{p.netloc}"
    entry = _robots_cache.get(origin)
    if entry is None or time.time() - entry[1] > 3600:
        rp = robotparser.RobotFileParser()
        try:
            r = requests.get(origin + "/robots.txt", headers={"User-Agent": USER_AGENT},
                             timeout=(3, 4))
            if r.status_code >= 400:
                rp = None                      # no robots.txt -> allowed
            else:
                rp.parse(r.text.splitlines())
        except requests.RequestException:
            rp = None
        entry = (rp, time.time())
        _robots_cache[origin] = entry
    rp = entry[0]
    return True if rp is None else rp.can_fetch(USER_AGENT, url)


# --------------------------------------------------------------------------
# Searching and downloading
# --------------------------------------------------------------------------
def _ddg_text(query, max_results=10, region="in-en"):
    """Raw DuckDuckGo text search. Kept separate so tests can replace it."""
    try:
        from ddgs import DDGS
    except ImportError:                         # older package name
        from duckduckgo_search import DDGS
    raw = DDGS().text(query, region=region, safesearch="moderate", max_results=max_results) or []
    out = []
    for r in raw:
        url = r.get("href") or r.get("url")
        if url:
            out.append({"title": (r.get("title") or "").strip(), "url": url,
                        "snippet": (r.get("body") or "").strip()})
    return out


def find_sources(query):
    """Search results with official sites first. Raises SearchUnavailable if nothing worked."""
    results, seen, errors = [], set(), []

    def add(items):
        for r in items:
            if r["url"] in seen:
                continue
            seen.add(r["url"])
            r["official"] = is_official(r["url"])
            results.append(r)

    try:
        add(_ddg_text(f"{query} site:gov.in OR site:nic.in"))
    except Exception as exc:
        errors.append(exc)
    if sum(1 for r in results if r["official"]) < 2:
        try:
            add(_ddg_text(f"{query} India government official portal"))
        except Exception as exc:
            errors.append(exc)

    if not results and errors:
        raise SearchUnavailable(str(errors[-1]))
    results.sort(key=lambda r: not r["official"])   # stable: official first
    return results


def fetch_html(url):
    """Return the page bytes, or None if it is unsafe, disallowed, not HTML or too slow."""
    if not is_safe_url(url) or not allowed_by_robots(url):
        return None
    current = url
    headers = {"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml",
               "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8"}
    for _ in range(4):                          # follow a few redirects, re-checking each hop
        try:
            resp = requests.get(current, headers=headers, timeout=FETCH_TIMEOUT,
                                stream=True, allow_redirects=False)
        except requests.RequestException:
            return None
        if resp.status_code in (301, 302, 303, 307, 308):
            nxt = resp.headers.get("Location")
            resp.close()
            if not nxt:
                return None
            current = urljoin(current, nxt)
            if not is_safe_url(current):
                return None
            continue
        if resp.status_code != 200 or "html" not in resp.headers.get("Content-Type", "").lower():
            resp.close()
            return None
        data = b""
        try:
            for chunk in resp.iter_content(65536):
                data += chunk
                if len(data) > MAX_PAGE_BYTES:
                    break
        except requests.RequestException:
            return None
        finally:
            resp.close()
        return data
    return None


# --------------------------------------------------------------------------
# Reading a page and picking the useful sentences
# --------------------------------------------------------------------------
def extract_text(data):
    """(title, visible text) from HTML bytes. Passing bytes lets BeautifulSoup detect Hindi encodings."""
    soup = BeautifulSoup(data, "html.parser")
    title = (soup.title.get_text(" ", strip=True) if soup.title else "")[:160]
    for tag in soup(["script", "style", "noscript", "nav", "header", "footer",
                     "aside", "form", "svg", "iframe"]):
        tag.decompose()
    return title, soup.get_text("\n")[:80000]


def split_sentences(text):
    out = []
    for line in text.splitlines():
        line = re.sub(r"\s+", " ", line).strip()
        if not line:
            continue
        for part in re.split(r"(?<=[.!?।])\s+", line):
            part = part.strip(" -•\t")
            if 40 <= len(part) <= 320:
                out.append(part)
    return out


def keywords(query):
    toks = re.findall(r"[a-z0-9]+|[\u0900-\u097F]+", query.lower())
    return [t for t in dict.fromkeys(toks)
            if t not in STOP_WORDS and (len(t) > 2 or not t.isascii())]


def _pattern(word):
    # Latin words must match as whole words ("pan" must not match "company").
    return re.compile(r"\b" + re.escape(word) + r"\b") if word.isascii() else re.compile(re.escape(word))


def score_sentences(text, kws):
    pats = [_pattern(k) for k in kws]
    scored = []
    for idx, s in enumerate(split_sentences(text)):
        low = s.lower()
        hits = sum(1 for p in pats if p.search(low))
        if hits == 0:
            continue
        boost = sum(1 for b in BOOST_WORDS if b in low)
        scored.append((hits * 2 + boost, idx, s))
    return scored


def compose_answer(page_texts, kws, max_sentences=5, max_chars=MAX_ANSWER_CHARS):
    cands = []
    for page_no, text in enumerate(page_texts):
        top = sorted(score_sentences(text, kws), key=lambda x: (-x[0], x[1]))[:3]
        cands.extend((score, page_no, idx, s) for score, idx, s in top)
    cands.sort(key=lambda c: -c[0])

    chosen, seen = [], set()
    for score, page_no, idx, s in cands:
        sig = re.sub(r"\W+", "", s.lower())[:60]
        if sig in seen:
            continue
        seen.add(sig)
        chosen.append((page_no, idx, s))
        if len(chosen) == max_sentences:
            break
    chosen.sort(key=lambda c: (c[0], c[1]))

    answer = ""
    for _, _, s in chosen:
        if len(answer) + len(s) + 1 > max_chars:
            break
        answer = f"{answer} {s}".strip()
    return answer


# --------------------------------------------------------------------------
# Last-resort general reference (clearly marked as unofficial)
# --------------------------------------------------------------------------
def wikipedia_summary(query):
    try:
        base = "https://en.wikipedia.org/w/api.php"
        headers = {"User-Agent": USER_AGENT}
        r = requests.get(base, headers=headers, timeout=8, params={
            "action": "query", "list": "search", "srsearch": query, "format": "json", "srlimit": 1})
        hits = r.json().get("query", {}).get("search", [])
        if not hits:
            return None
        title = hits[0]["title"]
        r = requests.get(base, headers=headers, timeout=8, params={
            "action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1,
            "titles": title, "format": "json"})
        page = next(iter(r.json()["query"]["pages"].values()))
        extract = (page.get("extract") or "").strip()
        if not extract:
            return None
        text = " ".join(re.split(r"(?<=[.!?])\s+", extract)[:3])[:MAX_ANSWER_CHARS]
        return {"title": title, "text": text,
                "url": "https://en.wikipedia.org/wiki/" + quote(title.replace(" ", "_"))}
    except Exception:
        return None


# --------------------------------------------------------------------------
# Public entry point
# --------------------------------------------------------------------------
def _to_language(text, lang):
    if not text or tr.detect_lang(text) == lang:
        return text
    res = tr.translate_text(text, target=lang)
    return res["text"] if res.get("ok") and res.get("text") else text


def _source_list(results, limit=5):
    out = []
    for r in results[:limit]:
        host = urlparse(r["url"]).hostname or r["url"]
        out.append({"title": r.get("title") or host, "url": r["url"], "official": bool(r.get("official"))})
    return out


def answer_question(q, lang="hi", context=""):
    """Look a question up on the internet. Returns a JSON-ready dict."""
    started = time.time()
    q = re.sub(r"\s+", " ", q or "").strip()
    context = re.sub(r"\s+", " ", context or "").strip()

    # 1. English query for searching and for matching sentences
    q_en = q
    if tr.detect_lang(q) == "hi":
        t = tr.translate_text(q, target="en")
        if t.get("ok") and t.get("text"):
            q_en = t["text"]
    full = f"{q_en} {context}".strip() if context and context.lower() not in q_en.lower() else q_en

    # 2. Search
    try:
        results = find_sources(full)
    except SearchUnavailable as exc:
        log.warning("search unavailable: %s", exc)
        results = None

    if not results:
        wiki = wikipedia_summary(full)
        if wiki:
            return {"ok": True, "official_found": False, "query": full,
                    "answer": _to_language(wiki["text"], lang),
                    "sources": [{"title": wiki["title"], "url": wiki["url"], "official": False}]}
        return {"ok": False, "error": "search_failed" if results is None else "none"}

    # 3. Read the best official pages in parallel
    official = [r for r in results if r["official"]]
    page_texts = []
    if official:
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [(r, pool.submit(fetch_html, r["url"])) for r in official[:3]]
            for r, fut in futures:
                remaining = max(1, TOTAL_BUDGET - (time.time() - started))
                try:
                    data = fut.result(timeout=remaining)
                except Exception:
                    data = None
                if data:
                    title, text = extract_text(data)
                    if title and not r.get("title"):
                        r["title"] = title
                    page_texts.append(text)

    # 4. Choose the sentences
    answer = compose_answer(page_texts, keywords(full)) if page_texts else ""
    if not answer:
        pool_ = official or results
        answer = " ".join(r["snippet"] for r in pool_[:3] if r.get("snippet"))[:MAX_ANSWER_CHARS]
    if not answer:
        return {"ok": False, "error": "none"}

    # 5. Answer in the user's language
    return {
        "ok": True,
        "official_found": bool(official),
        "query": full,
        "answer": _to_language(answer, lang),
        "sources": _source_list(results),
    }

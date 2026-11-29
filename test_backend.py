"""Tests for the Python backend. No internet is used: every network call is replaced.

Run from the project folder:   python -m unittest discover -s tests -v
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

_tmp = tempfile.mkdtemp()
os.environ["JANAVANI_DB"] = os.path.join(_tmp, "test.db")

import db            # noqa: E402
import translate as tr   # noqa: E402
import websearch as ws   # noqa: E402

SAMPLE_HTML = b"""<html><head><title>PM Kisan portal</title></head><body>
<nav>Home About Contact Login Menu Menu Menu</nav>
<p>Farmers can register for the scheme by visiting the official portal and choosing New Farmer Registration.</p>
<p>The portal asks for the Aadhaar number, the bank account details and the land records of the farmer.</p>
<p>Copyright notice and unrelated footer text that mentions nothing at all useful here today.</p>
<script>var x = 1;</script></body></html>"""


class TranslateHelpers(unittest.TestCase):
    def test_detect_lang(self):
        self.assertEqual(tr.detect_lang("जन्म प्रमाण पत्र कैसे बनवाएं"), "hi")
        self.assertEqual(tr.detect_lang("how to get a birth certificate"), "en")
        self.assertEqual(tr.detect_lang("12345"), "en")

    def test_chunk_text_respects_limit(self):
        text = "\n".join(["word " * 30] * 10)
        for block in tr.chunk_text(text, 200):
            self.assertLessEqual(len(block), 200)
        self.assertEqual(tr.chunk_text("", 100), [])

    def test_same_language_is_not_translated(self):
        out = tr.translate_text("hello world", target="en")
        self.assertTrue(out["ok"])
        self.assertEqual(out["provider"], "none")

    def test_provider_fallback(self):
        with mock.patch.object(tr, "_google", side_effect=RuntimeError("blocked")), \
             mock.patch.object(tr, "_mymemory", return_value="नमस्ते दुनिया"):
            out = tr.translate_text("hello world", target="hi")
        self.assertTrue(out["ok"])
        self.assertEqual(out["provider"], "mymemory")

    def test_all_providers_fail(self):
        with mock.patch.object(tr, "_google", side_effect=RuntimeError("a")), \
             mock.patch.object(tr, "_mymemory", side_effect=RuntimeError("b")):
            out = tr.translate_text("hello world", target="hi")
        self.assertFalse(out["ok"])

    def test_long_text_is_marked_truncated(self):
        with mock.patch.object(tr, "_google", return_value="x"):
            out = tr.translate_text("a " * 5000, target="hi")
        self.assertTrue(out["truncated"])


class SafetyTests(unittest.TestCase):
    def test_official_domains(self):
        self.assertTrue(ws.is_official("https://pmkisan.gov.in/x"))
        self.assertTrue(ws.is_official("https://eshram.gov.in"))
        self.assertTrue(ws.is_official("https://nrega.nic.in/a"))
        self.assertTrue(ws.is_official("https://www.pan.utiitsl.com/PAN/"))
        self.assertTrue(ws.is_official("https://onlineservices.proteantech.in/paam/x"))
        self.assertFalse(ws.is_official("https://fake-gov.in.evil.com/"))
        self.assertFalse(ws.is_official("https://notgov.in/"))
        self.assertFalse(ws.is_official("https://www.paytm.com/faqs"))

    def test_unsafe_urls_blocked(self):
        for url in ("http://127.0.0.1/", "http://localhost/", "http://10.0.0.5/",
                    "http://192.168.1.1/", "http://169.254.169.254/latest/meta-data",
                    "file:///etc/passwd", "ftp://example.com/x", "javascript:alert(1)"):
            self.assertFalse(ws.is_safe_url(url), url)

    def test_fetch_refuses_unsafe_url(self):
        with mock.patch.object(ws.requests, "get") as get:
            self.assertIsNone(ws.fetch_html("http://127.0.0.1:8000/secret"))
            get.assert_not_called()


class SummaryTests(unittest.TestCase):
    def test_extract_text_removes_scripts_and_nav(self):
        title, text = ws.extract_text(SAMPLE_HTML)
        self.assertEqual(title, "PM Kisan portal")
        self.assertNotIn("var x", text)
        self.assertNotIn("Menu Menu", text)

    def test_keywords(self):
        kws = ws.keywords("How to apply for PM Kisan registration in India")
        self.assertIn("kisan", kws)
        self.assertIn("registration", kws)
        self.assertNotIn("how", kws)
        self.assertNotIn("india", kws)

    def test_compose_answer_picks_relevant_sentences(self):
        _, text = ws.extract_text(SAMPLE_HTML)
        answer = ws.compose_answer([text], ws.keywords("PM Kisan farmer registration documents"))
        self.assertIn("New Farmer Registration", answer)
        self.assertNotIn("Copyright", answer)
        self.assertLessEqual(len(answer), ws.MAX_ANSWER_CHARS)

    def test_whole_word_keyword_matching(self):
        text = "The company expansion plan was announced yesterday by the board of directors today."
        self.assertEqual(ws.score_sentences(text, ["pan"]), [])


class AnswerQuestionTests(unittest.TestCase):
    RESULTS = [
        {"title": "PM-KISAN", "url": "https://pmkisan.gov.in/", "snippet": "Official scheme site", "official": True},
        {"title": "Blog", "url": "https://blog.example.com/p", "snippet": "A blog about farming schemes", "official": False},
    ]

    def test_official_page_answer(self):
        with mock.patch.object(ws, "find_sources", return_value=[dict(r) for r in self.RESULTS]), \
             mock.patch.object(ws, "fetch_html", return_value=SAMPLE_HTML):
            out = ws.answer_question("PM Kisan farmer registration", lang="en")
        self.assertTrue(out["ok"])
        self.assertTrue(out["official_found"])
        self.assertIn("New Farmer Registration", out["answer"])
        self.assertEqual(out["sources"][0]["url"], "https://pmkisan.gov.in/")
        self.assertTrue(out["sources"][0]["official"])

    def test_falls_back_to_snippets_when_page_blocked(self):
        with mock.patch.object(ws, "find_sources", return_value=[dict(r) for r in self.RESULTS]), \
             mock.patch.object(ws, "fetch_html", return_value=None):
            out = ws.answer_question("PM Kisan registration", lang="en")
        self.assertTrue(out["ok"])
        self.assertIn("Official scheme site", out["answer"])

    def test_no_official_result_is_flagged(self):
        only_blog = [dict(self.RESULTS[1])]
        with mock.patch.object(ws, "find_sources", return_value=only_blog):
            out = ws.answer_question("farming schemes", lang="en")
        self.assertTrue(out["ok"])
        self.assertFalse(out["official_found"])

    def test_hindi_question_is_translated_for_search_and_answer(self):
        calls = []

        def fake_translate(text, target="auto", source="auto"):
            calls.append((text, target))
            return {"ok": True, "text": "farmer registration" if target == "en" else "किसान पंजीकरण जानकारी"}

        with mock.patch.object(ws.tr, "translate_text", side_effect=fake_translate), \
             mock.patch.object(ws, "find_sources", return_value=[dict(r) for r in self.RESULTS]) as find, \
             mock.patch.object(ws, "fetch_html", return_value=SAMPLE_HTML):
            out = ws.answer_question("किसान पंजीकरण कैसे करें", lang="hi")
        self.assertEqual(find.call_args[0][0], "farmer registration")
        self.assertEqual(out["answer"], "किसान पंजीकरण जानकारी")

    def test_search_failure_reports_error(self):
        with mock.patch.object(ws, "find_sources", side_effect=ws.SearchUnavailable("rate limited")), \
             mock.patch.object(ws, "wikipedia_summary", return_value=None):
            out = ws.answer_question("anything here", lang="en")
        self.assertFalse(out["ok"])
        self.assertEqual(out["error"], "search_failed")

    def test_no_results(self):
        with mock.patch.object(ws, "find_sources", return_value=[]), \
             mock.patch.object(ws, "wikipedia_summary", return_value=None):
            out = ws.answer_question("zzzz qqqq", lang="en")
        self.assertEqual(out, {"ok": False, "error": "none"})

    def test_find_sources_puts_official_first(self):
        raw = [
            {"title": "a", "url": "https://blog.example.com/1", "snippet": ""},
            {"title": "b", "url": "https://pmkisan.gov.in/", "snippet": ""},
            {"title": "c", "url": "https://x.nic.in/", "snippet": ""},
        ]
        with mock.patch.object(ws, "_ddg_text", return_value=[dict(r) for r in raw]):
            out = ws.find_sources("pm kisan")
        self.assertTrue(out[0]["official"] and out[1]["official"])
        self.assertFalse(out[2]["official"])


class CacheTests(unittest.TestCase):
    def setUp(self):
        db.init_db()

    def test_roundtrip_and_expiry(self):
        key = db.make_key("hi", "Question  Text", "ctx")
        self.assertEqual(key, db.make_key("HI", "question text", "CTX"))   # normalised
        self.assertIsNone(db.cache_get(key, 60))
        db.cache_set(key, {"ok": True, "answer": "नमस्ते"})
        self.assertEqual(db.cache_get(key, 60)["answer"], "नमस्ते")
        self.assertIsNone(db.cache_get(key, -1))                            # expired


class RouteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import app as app_module
        cls.app_module = app_module
        cls.client = app_module.app.test_client()

    def setUp(self):
        self.app_module._hits.clear()

    def test_home_page_and_services(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        data = self.client.get("/api/services").get_json()
        self.assertGreaterEqual(len(data), 15)

    def test_ask_validates_input(self):
        r = self.client.post("/api/ask", json={"q": "a"})
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/ask", data="not json", content_type="text/plain")
        self.assertEqual(r.status_code, 400)

    def test_ask_uses_cache_second_time(self):
        fake = {"ok": True, "answer": "hello", "sources": [], "official_found": True}
        with mock.patch.object(self.app_module.websearch, "answer_question", return_value=dict(fake)) as aq:
            r1 = self.client.post("/api/ask", json={"q": "unique cache question one", "lang": "en"})
            r2 = self.client.post("/api/ask", json={"q": "unique cache question one", "lang": "en"})
        self.assertEqual(r1.get_json()["answer"], "hello")
        self.assertTrue(r2.get_json()["cached"])
        self.assertEqual(aq.call_count, 1)

    def test_ask_errors_are_not_cached(self):
        with mock.patch.object(self.app_module.websearch, "answer_question",
                               return_value={"ok": False, "error": "none"}) as aq:
            self.client.post("/api/ask", json={"q": "nothing found here"})
            self.client.post("/api/ask", json={"q": "nothing found here"})
        self.assertEqual(aq.call_count, 2)

    def test_ask_server_error(self):
        with mock.patch.object(self.app_module.websearch, "answer_question", side_effect=RuntimeError("boom")):
            r = self.client.post("/api/ask", json={"q": "this will crash it"})
        self.assertEqual(r.status_code, 500)
        self.assertFalse(r.get_json()["ok"])

    def test_rate_limit(self):
        with mock.patch.object(self.app_module.websearch, "answer_question",
                               return_value={"ok": False, "error": "none"}):
            codes = [self.client.post("/api/ask", json={"q": f"question number {i}"}).status_code
                     for i in range(self.app_module.RATE_LIMIT + 3)]
        self.assertEqual(codes[-1], 429)

    def test_translate_route(self):
        ok = {"ok": True, "text": "नमस्ते", "target": "hi", "source": "en", "provider": "google", "truncated": False}
        with mock.patch.object(self.app_module.tr, "translate_text", return_value=ok):
            r = self.client.post("/api/translate", json={"text": "hello", "target": "hi"})
        self.assertEqual(r.get_json()["text"], "नमस्ते")
        self.assertEqual(self.client.post("/api/translate", json={"text": "  "}).status_code, 400)
        with mock.patch.object(self.app_module.tr, "translate_text",
                               return_value={"ok": False, "error": "unavailable"}):
            self.assertEqual(self.client.post("/api/translate", json={"text": "hello"}).status_code, 502)


if __name__ == "__main__":
    unittest.main()

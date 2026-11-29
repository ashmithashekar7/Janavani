"""Checks the service data and (if Node.js is installed) the JavaScript matcher.

Run from the project folder:   python -m unittest discover -s tests -v
"""
import json
import os
import shutil
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVICES = os.path.join(ROOT, "data", "services.json")
INTENT_JS = os.path.join(ROOT, "static", "js", "intent.js")


def load():
    with open(SERVICES, encoding="utf-8") as f:
        return json.load(f)


class ServiceDataTests(unittest.TestCase):
    def setUp(self):
        self.services = load()

    def test_enough_services(self):
        self.assertGreaterEqual(len(self.services), 15)

    def test_required_fields(self):
        for s in self.services:
            for key in ("id", "name_hi", "name_en", "synonyms", "steps_hi", "steps_en",
                        "docs_hi", "docs_en", "fee_note_hi", "fee_note_en", "portal"):
                self.assertIn(key, s, f"{s.get('id')} is missing {key}")
                self.assertTrue(s[key], f"{s['id']}.{key} is empty")

    def test_ids_unique(self):
        ids = [s["id"] for s in self.services]
        self.assertEqual(len(ids), len(set(ids)))

    def test_hindi_and_english_lists_match(self):
        for s in self.services:
            self.assertEqual(len(s["steps_hi"]), len(s["steps_en"]), s["id"])
            self.assertEqual(len(s["docs_hi"]), len(s["docs_en"]), s["id"])

    def test_portals_are_https(self):
        for s in self.services:
            self.assertTrue(s["portal"].startswith("https://"), s["id"])

    def test_no_example_placeholder_portal(self):
        for s in self.services:
            self.assertNotIn("example.gov.in", s["portal"], s["id"])

    def test_strong_synonyms_not_shared(self):
        """A strong synonym used by two services would make a tie for every question."""
        seen = {}
        for s in self.services:
            for syn in s["synonyms"]:
                key = " ".join(syn.lower().split())
                if key in seen and seen[key] != s["id"]:
                    self.fail(f"'{syn}' is a strong synonym of both {seen[key]} and {s['id']}")
                seen[key] = s["id"]


@unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
class MatcherTests(unittest.TestCase):
    """Runs static/js/intent.js in Node and checks that each service finds itself."""

    @classmethod
    def setUpClass(cls):
        cls.services = load()

    def match(self, text):
        script = (
            "global.window = {};"
            f"require({json.dumps(INTENT_JS)});"
            f"const services = require({json.dumps(SERVICES)});"
            f"const r = window.matchService([{json.dumps(text)}], services);"
            "console.log(JSON.stringify({id: r.service && r.service.id, score: r.score,"
            " tie: r.tie, n: r.candidates.length}));"
        )
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout)

    def test_every_service_finds_itself_by_name(self):
        for s in self.services:
            for name in (s["name_hi"], s["name_en"]):
                r = self.match(name)
                self.assertEqual(r["id"], s["id"], f"'{name}' matched {r['id']}")
                self.assertFalse(r["tie"], f"'{name}' is a tie")

    def test_examples(self):
        cases = {
            "जन्म प्रमाण पत्र कैसे बनवाएं?": "birth_certificate",
            "how do I get a birth certificate": "birth_certificate",
            "mujhe janam praman patra chahiye": "birth_certificate",
            "बर्थ सर्टिफिकेट बनवाना है": "birth_certificate",
            "income certificate": "income_certificate",
            "आधार कार्ड अपडेट": "aadhaar",
            "pan card apply": "pan_card",
            "आयुष्मान कार्ड": "ayushman_bharat",
            "ration card": "ration_card",
            "पीएम किसान": "pm_kisan",
        }
        for text, expected in cases.items():
            self.assertEqual(self.match(text)["id"], expected, text)

    def test_generic_word_is_ambiguous(self):
        r = self.match("certificate")
        self.assertLess(r["score"], 2)
        self.assertGreater(r["n"], 1)

    def test_no_false_match_inside_words(self):
        self.assertIsNone(self.match("company japan")["id"])      # "pan" inside other words
        self.assertIsNone(self.match("birthday party")["id"])     # "birth" inside "birthday"

    def test_unknown_question_matches_nothing(self):
        self.assertIsNone(self.match("what is the weather")["id"])


if __name__ == "__main__":
    unittest.main()

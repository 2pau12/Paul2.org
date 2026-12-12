"""Offline regression checks for the packaged Thaleon helper."""
import unittest
from unittest.mock import patch
import p2ai as ai


class Answers(unittest.TestCase):
    def setUp(self):
        ai.p2more.H = ai.p2facts.H = ai
        network = patch.object(ai, "get_json", return_value={})
        self.fetch = network.start()
        self.addCleanup(network.stop)

    def test_project(self):
        def ask(q):
            return ai.answer(q, [], "en")
        self.assertIn("Thaleon", ask("What is your name?")["text"])
        self.assertIn("messaging app", ask("What is Paul2?")["text"])
        self.assertIn("Paul Zatschler", ask("Who founded Paul2?")["text"])
        self.assertEqual(ask("Where is dark mode?")["acts"][0]["go"], "#/settings/appearance")
        self.assertIn("moon", ai.answer("Where is dark mode?", [], "en", owner_preview=True)["text"])
        links = ask("Links to YouTube and GitHub")["acts"]
        self.assertEqual({a["url"] for a in links}, {"https://www.youtube.com", "https://github.com"})

    def test_code(self):
        lesson = ai.answer("Show me a Python loop", [], "en")
        self.assertIn("docs.python.org", lesson["src"]["url"])
        self.assertIn("\n    print", lesson["text"])
        for lang, word in [("fr","boucle"), ("de","Schleife")]:
            self.assertIn(word, ai.python_lesson("Python loop", lang)["text"])
        self.assertEqual(ai.wiki_notes("Debug my Python code"), (None, None))
        self.fetch.assert_not_called()

    def test_grounding(self):
        self.fetch.return_value = {"query":{"pages":[
            {"title":"Gravity", "index":1, "extract":"Gravity attracts masses."},
            {"title":"Gravity film", "index":2, "extract":"A movie called Gravity."}]}}
        with patch.object(ai, "try_pc", return_value="Gravity attracts masses.") as pc:
            result = ai.ask_llm("What is gravity?", [], "en", use_pc=True)
            self.assertTrue(result["src"]["url"].endswith("/wiki/Gravity"))
            self.assertNotIn("movie", pc.call_args.args[0][-1]["content"])
        self.assertEqual(ai.answer("Where did you get that from?", [], "en", has_source=True)["kind"],"source")
        self.assertNotIn("src", ai.model_answer("[UNKNOWN]", "en", result["src"], "pc"))
        self.assertEqual(ai.model_answer("See https://madeup.example", "en", None, "basic")["kind"],"unknown")
        self.assertEqual(ai.ask_llm("Who founded Xyzquux?", [], "en")["text"], "Sorry, I don't have an answer to that.")


if __name__ == "__main__":
    unittest.main()

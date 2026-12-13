"""Run with PYTHONPATH set to the extracted server's ai directory."""
import unittest
from unittest.mock import patch
import p2ai as ai


class Presidency(unittest.TestCase):
    def setUp(self):
        self.history = [dict(r="u", t="Ist Donald Trump Präsident der USA?"),
                        dict(r="a", t="Donald Trump war von 2017 bis 2021 Präsident.")]

    @patch.object(ai, "current_us_term", return_value=True)
    def test_followup(self, check):
        year = ai.datetime.now(ai.timezone.utc).year
        if not 2025 <= year <= 2029:
            self.skipTest("Outside this term")
        for q in ["Wer ist der US-Präsident?", "Ist Trump noch Präsident?",
                  f"Wir haben {year}.", f"Wir sind im Jahr {year}!", "Ist er noch Präsident?"]:
            result = ai.answer(q, self.history, "de")
            self.assertIn("zweite Amtszeit", result["text"])
            self.assertEqual(result["src"]["url"],ai.US_TERM_URL)

    @patch.object(ai, "current_us_term", return_value=False)
    def test_unknown(self, check):
        self.assertEqual(ai.answer("Who is the US president?", [], "en"), ai.unknown("en"))

    def test_boundaries(self):
        for question in ["Wer ist Präsident von Frankreich?", "Who was US president in 2017?",
                         "Who is the vice president of the USA?", "What is President Trump's age?"]:
            self.assertIsNone(ai.presidency(question,self.history,"en"))
        self.assertIsNone(ai.presidency("Wir haben 2026.",[],"de"))

    def test_source(self):
        for status, expected in [("Present",True), ("2029",False)]:
            with patch.object(ai, "cache", ai.Cache()), patch.object(ai.urllib.request, "urlopen") as get:
                response = get.return_value.__enter__.return_value
                response.geturl.return_value = ai.US_TERM_URL
                response.read.return_value = ("Donald J. Trump 2025&ndash;"+status+
                    " <b>47th President</b> · Second Term").encode()
                self.assertEqual(ai.current_us_term(),expected)
                self.assertEqual(get.call_args.args[0].full_url,ai.US_TERM_URL)


if __name__ == "__main__":
    unittest.main()

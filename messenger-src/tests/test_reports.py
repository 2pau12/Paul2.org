"""School reports from different school systems (made-up data only), quiz grading and Greek in Latin letters.
Run in the unpacked server's ai directory: cd ai && python3 -m pytest .../test_reports.py"""
import datetime
import json
import threading
import unittest
import p2athena
import p2report

LOCK = threading.BoundedSemaphore(1)
DAY = datetime.date(2026, 12, 18)


def model(reply):
    calls = []
    def generate(req, lang, _a, _route):
        calls.append(req)
        return {"mode": "smart", "text": json.dumps(reply)}
    generate.calls = calls
    return generate


# A Flemish trimester report like Smartschool prints it (pdftotext -layout), with a made-up student.
SMART = """Kerstrapport                                                         2026-2027
Leerling: Alex Voorbeeld                                   Klas 4A
                      Dagelijks werk    Examen      Totaal
Latijn                      70,1          54,9        62,5     Goed gewerkt, blijf de
                                                               woordenschat herhalen.
Wiskunde                    66,5          61,7        64,1
Engels                      86,5                      86,5
Geschiedenis                66,4          67,0        66,7
Algemeen totaal                                       70,6
"""
SAMPLES = {
    "nl": "Cijferlijst eerste periode 2026-2027\nVak                 Cijfer\nNederlands           6,8\nEngels               7,9\nWiskunde             5,4\nGeschiedenis         8,1\nBiologie             7,0\nGemiddelde           7,0\n",
    "fr": "BULLETIN DU PREMIER TRIMESTRE   2026-2027\nMatière                Moyenne      Appréciation\nFrançais               12,5/20      Bon trimestre, continuez.\nMathématiques          9/20         Des difficultés en géométrie, il faut\n                                    travailler plus.\nHistoire-Géographie    14/20        Très bon travail en classe.\nAnglais                16,5/20      Excellent.\nMoyenne générale       13/20\n",
    "en": "Report card - Fall term\tYear 2026-2027\nSubject\tCourse work\tExam\tTotal\nMathematics\t78\t70\t74\nEnglish\t88\t91\t90\nScience\t65\t60\t62\nHistory\t82\t\t82\nOverall\t\t\t77\n",
    "de": "Halbjahreszeugnis 2026/2027\nFach            Note\nDeutsch           2\nMathematik        3\nEnglisch          1\nBiologie          4\n",
    "colon": "School report Term 1\nMaths: 78%\nEnglish: 85%\nPhysics: 61%\nArt: 92%\n",
}


def subj(rep, name):
    return next(s for s in rep["subjects"] if s["name"] == name)


class Reports(unittest.TestCase):
    def test_smartschool_style_columns_total_and_comment(self):
        r = p2report.parse(SMART, None, DAY)
        self.assertEqual(r["name"], "Kerstrapport")
        self.assertEqual(r["date"], "2026-12-18")
        la = subj(r, "Latijn")
        self.assertEqual((la["dw"], la["ex"], la["pct"]), (70.1, 54.9, 62.5))
        self.assertIn("woordenschat herhalen", la["comment"])
        self.assertEqual(subj(r, "Engels")["pct"], 86.5)
        self.assertEqual(r["overall"], 70.6)
        self.assertNotIn("Alex", json.dumps(r["subjects"]))

    def test_other_school_systems(self):
        nl = p2report.parse(SAMPLES["nl"], None, DAY)
        self.assertEqual(subj(nl, "Nederlands")["pct"], 68.0)            # 6,8 out of 10
        self.assertEqual(nl["overall"], 70.0)
        fr = p2report.parse(SAMPLES["fr"], None, DAY)
        self.assertEqual(subj(fr, "Français")["pct"], 62.5)               # 12,5/20
        self.assertIn("géométrie", subj(fr, "Mathématiques")["comment"])
        en = p2report.parse(SAMPLES["en"], None, DAY)
        m = subj(en, "Mathematics")
        self.assertEqual((m["dw"], m["ex"], m["pct"]), (78.0, 70.0, 74.0))
        self.assertEqual(en["overall"], 77.0)
        de = p2report.parse(SAMPLES["de"], None, DAY)
        self.assertEqual(de["date"], "2027-01-31")
        self.assertEqual(subj(de, "Englisch")["pct"], 100.0)              # German 1 is the best grade
        self.assertEqual(subj(de, "Biologie")["pct"], 40.0)
        co = p2report.parse(SAMPLES["colon"], None, DAY)
        self.assertEqual([s["pct"] for s in co["subjects"]], [78.0, 85.0, 61.0, 92.0])
        for t in SAMPLES.values():
            self.assertTrue(p2report.looks_like_report(t))
        self.assertFalse(p2report.looks_like_report("Chapter 3: the passé composé\nJ'ai mangé 3 pommes."))

    def test_report_mode_reads_tables_without_a_model(self):
        gen = model({})
        r = p2athena.study({"mode": "report", "text": SAMPLES["fr"], "today": "2026-12-18"}, gen, LOCK, "test", "smart")
        self.assertEqual(r["model"], "source")
        self.assertEqual(len(r["subjects"]), 4)
        self.assertEqual(gen.calls, [])

    def test_report_mode_model_fallback_keeps_only_real_subjects(self):
        text = "Pagella del primo quadrimestre\nItaliano otto, Matematica sette e mezzo, Storia nove."
        gen = model({"name": "Pagella", "overall": None, "subjects": [
            {"name": "Italiano", "pct": 80, "comment": ""}, {"name": "Matematica", "pct": 75},
            {"name": "Storia", "pct": 90}, {"name": "Chimica", "pct": 50}]})
        r = p2athena.study({"mode": "report", "text": text, "today": "2026-12-18"}, gen, LOCK, "test", "smart")
        self.assertEqual([s["name"] for s in r["subjects"]], ["Italiano", "Matematica", "Storia"])


class ReportDates(unittest.TestCase):
    """Most reports have no date, only a name: they still go on the line in the right order."""
    def test_names_and_periods(self):
        later = datetime.date(2027, 7, 1)
        names = ["Herfstrapport", "Winterrapport", "Kerstrapport", "Krokusrapport", "Paasrapport", "Pinksterrapport", "Zomerrapport"]
        dates = [p2report._date(n, n + " 2026-2027", later) for n in names]
        self.assertEqual(dates, sorted(dates))
        self.assertEqual(dates[0], "2026-10-30")
        self.assertEqual(dates[4], "2027-03-19")                                    # Easter 2027 is on 28 March
        cases = {"BULLETIN DU DEUXIÈME TRIMESTRE 2026-2027": "2027-03-31", "Report card Term 2\n2026-2027": "2027-03-31",
                 "Report card - 1st term\nYear 2026-2027": "2026-12-20", "Halbjahreszeugnis 2026/2027": "2027-01-31",
                 "Jahreszeugnis 2026/2027": "2027-06-30", "Pagella secondo quadrimestre 2026-2027": "2027-06-30",
                 "Bulletin du 1er trimestre (Noël) 2026-2027": "2026-12-20"}
        for text, want in cases.items():
            self.assertEqual(p2report._date(text.split("\n")[0], text, later), want, text)

    def test_a_printed_date_wins_but_not_one_in_a_comment(self):
        self.assertEqual(p2report._date("Rapport", "Rapport 2026-2027\nDatum: 18/12/2026\nLatijn 70", DAY), "2026-12-18")
        self.assertEqual(p2report._date("Report", "School report\nIssued 12 December 2026", DAY), "2026-12-12")
        comment = "Goed gewerkt, je toets van dinsdag 8 december 2026 was een mooi resultaat, blijf zo doorgaan met herhalen"
        self.assertEqual(p2report._date("Kerstrapport", "Kerstrapport 2026-2027\n" + comment + "\n" + "x\n" * 20, DAY), "2026-12-18")


class QuizGrading(unittest.TestCase):
    def test_exact_short_answer_needs_no_model(self):
        gen = model({"score": 0, "feedback": "x"})
        r = p2athena.study({"mode": "grade", "question": "Le verbe 'manger' au passé composé (je)", "key": "j'ai mangé", "answer": "J'ai mangé"},
                           gen, LOCK, "test", "smart")
        self.assertEqual(r["score"], 1.0)
        self.assertEqual(gen.calls, [])

    def test_a_different_word_is_wrong(self):
        # "compose" for "composer": the model gave half points, a short answer that is not right scores 0.
        gen = model({"score": 0.5, "feedback": "Close."})
        r = p2athena.study({"mode": "grade", "question": "Infinitive of 'composé'?", "key": "composer", "answer": "compose"},
                           gen, LOCK, "test", "smart")
        self.assertEqual(r["score"], 0)


class GreekInLatinLetters(unittest.TestCase):
    def test_hint(self):
        self.assertIn("λυειν", p2athena._greek_hint("what does luein mean in old greek"))
        self.assertIn("ανθροπος", p2athena._greek_hint('Wat betekent "anthropos" in het Grieks?'))
        self.assertEqual(p2athena._greek_hint("what does λύειν mean in greek"), "")
        self.assertEqual(p2athena._greek_hint("what does photosynthesis mean"), "")

    def test_chat_prompt_asks_for_tables_and_greek(self):
        gen = model({"intent": "question", "reply": "| a | b |"})
        p2athena.study({"mode": "chat", "question": "what does luein mean in old greek", "context": json.dumps({"today": "2026-12-18"})}, gen, LOCK, "test", "smart")
        system, user = gen.calls[0]["messages"][0]["content"], gen.calls[0]["messages"][1]["content"]
        self.assertIn("Markdown table", system)
        self.assertIn("plural rows under them", system)
        self.assertIn("λυειν", user)


if __name__ == "__main__":
    unittest.main()

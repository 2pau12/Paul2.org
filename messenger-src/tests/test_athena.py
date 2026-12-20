"""Athena study requests. Run against the unpacked server's ai directory (cd ai && python3 -m pytest ...). No model needed."""
import datetime
import json
import threading
import unittest
import p2athena

LOCK = threading.BoundedSemaphore(1)


def model(reply):
    """A fake generate() that returns one fixed JSON object and records the prompts."""
    calls = []
    def generate(req, lang, _a, _route):
        calls.append(req)
        return {"mode": "smart", "text": json.dumps(reply) if not isinstance(reply, str) else reply}
    generate.calls = calls
    return generate


def run(body, reply, route="smart"):
    """route "smart": the student's PC answers (the default tier). False: the student picked Easy (the server model)."""
    gen = model(reply)
    return p2athena.study(body, gen, LOCK, "test", route), gen.calls


# A phrase that only the long (PC) chat prompt contains.
LONG = "Respond to the latest message and extract structured data"

class ExactMath(unittest.TestCase):
    def test_answers_without_a_model(self):
        self.assertIn("0.2", p2athena.exact_math("what's 7 divided by 35"))
        self.assertIn("156", p2athena.exact_math("12 x 13"))
        self.assertIn("12", p2athena.exact_math("wat is 3 keer 4"))
        self.assertIn("undefined", p2athena.exact_math("5/0"))
        self.assertIsNone(p2athena.exact_math("what is photosynthesis"))

    def test_chat_uses_exact_math_first(self):
        out, calls = run({"mode": "chat", "question": "7 divided by 35", "context": "{}"}, {"reply": "wrong"})
        self.assertEqual(out["model"], "exact")
        self.assertEqual(calls, [])


class Vocabulary(unittest.TestCase):
    LIST = "Spanish – Unidad 3 vocabulary (test 19 January)\nla casa - the house\nel perro - the dog\nla playa - the beach\nel coche - the car\n"

    def test_heading_is_not_a_card(self):
        pairs = p2athena.vocab_pairs(self.LIST)
        self.assertEqual([p["front"] for p in pairs], ["la casa", "el perro", "la playa", "el coche"])

    def test_greek_word_list_keeps_accents(self):
        pairs = p2athena.vocab_pairs("ὁ λόγος - het woord\nἡ ὁδός - de weg\nτὸ δῶρον - het geschenk\nἡ γυναῖκα - de vrouw")
        self.assertEqual(pairs[0], {"front": "ὁ λόγος", "back": "het woord"})
        self.assertEqual(len(pairs), 4)

    def test_digest_of_a_list_needs_no_model(self):
        out, calls = run({"mode": "digest", "text": self.LIST, "name": "vocab.txt"}, {})
        self.assertEqual(out["model"], "source")
        self.assertEqual(len(out["terms"]), 4)
        self.assertEqual(calls, [])

    def test_prose_is_not_a_list(self):
        self.assertEqual(p2athena.vocab_pairs("Photosynthesis happens in chloroplasts.\nIt needs light.\nPlants make glucose.\nOxygen is released."), [])


class Digest(unittest.TestCase):
    def test_terms_must_be_in_the_file(self):
        text = "Chapter 5 Photosynthesis\nChlorophyll: the green pigment that absorbs light."
        out, _ = run({"mode": "digest", "text": text, "name": "bio.pdf"},
                     {"summary": "Photosynthesis.", "topics": ["Photosynthesis"],
                      "terms": [{"t": "Chlorophyll", "m": "green pigment"}, {"t": "Mitochondria", "m": "made up"}], "dates": []})
        self.assertEqual([t["t"] for t in out["terms"]], ["Chlorophyll"])
        self.assertEqual(out["topics"], ["Photosynthesis"])


class Chat(unittest.TestCase):
    def test_collects_tests_and_drops_past_dates(self):
        today = datetime.date.today()
        future, past = (today + datetime.timedelta(days=20)).isoformat(), (today - datetime.timedelta(days=3)).isoformat()
        out, calls = run({"mode": "chat", "question": "Biology and history tests", "context": json.dumps({"today": today.isoformat()})},
                         {"intent": "info", "reply": "When is history?",
                          "exams": [{"title": "Biology", "date": future, "topics": ["cells", "genetics"], "hours": 4},
                                    {"title": "History", "date": past, "topics": []}],
                          "daily_minutes": 92, "start": "16:30", "days_off": [], "ops": [], "topic": ""})
        self.assertEqual(out["exams"][0]["date"], future)
        self.assertEqual(out["exams"][1]["date"], "")
        self.assertEqual(out["daily_minutes"], 90)
        self.assertEqual(out["start"], "16:30")
        # The model gets a ready-made calendar so it never works out weekdays itself.
        self.assertIn(today.isoformat(), calls[0]["messages"][0]["content"])

    def test_replan_ops_only_for_replan(self):
        out, _ = run({"mode": "chat", "question": "I didn't finish today", "context": "{}"},
                     {"intent": "replan", "reply": "Moved.", "ops": [{"op": "carry"}, {"op": "explode"}]})
        self.assertEqual([o["op"] for o in out["ops"]], ["carry"])

    def test_bad_json_gets_a_short_prompt_then_plain_text(self):
        # Long form twice, then the short form for the server model; its words are kept as a plain answer.
        out, calls = run({"mode": "chat", "question": "hello", "context": "{}"}, "not json")
        self.assertEqual(len(calls), 3)
        self.assertIn("fill in this JSON", calls[2]["messages"][0]["content"])
        self.assertTrue(all(c.get("response_format") == {"type": "json_object"} for c in calls))
        self.assertEqual((out["intent"], out["reply"]), ("chat", "not json"))

    def test_unusable_output_is_reported(self):
        out, calls = run({"mode": "chat", "question": "hello", "context": "{}"}, '{"intent": "chat", "exams": [')
        self.assertEqual(out, {"error": "model"})
        self.assertEqual(len(calls), 3)

    def test_short_prompt_when_the_long_one_fails(self):
        # The small server model can't take the long prompt (4096 tokens); the short one still adds the goal.
        def generate(req, lang, _a, route):
            generate.routes.append(route)
            if len(req["messages"][0]["content"]) > 4000:
                raise ValueError("context")
            return {"mode": "basic", "text": json.dumps({"intent": "info", "reply": "How many minutes a day?",
                                                         "exams": [{"title": "Greek", "type": "language", "date": "2099-01-08"}]})}
        generate.routes = []
        out = p2athena.study({"mode": "chat", "question": "I want to learn Greek for a week", "context": "{}", "tier": "deep"}, generate, LOCK, "test", "deep")
        self.assertEqual(generate.routes, ["deep", False])
        self.assertEqual((out["intent"], out["exams"][0]["title"], out["exams"][0]["type"]), ("info", "Greek", "language"))

    def test_small_model_still_understands_goals_without_tests(self):
        # Dec 18: the PC was off, the small server model answered every turn with the same chatty paragraph and no JSON,
        # so nothing was saved. Athena now reads the plain facts from the student's own words.
        said = "Hello! I hear you, and I completely understand the frustration with your grades. It is normal to feel that way with a demanding job."
        def generate(req, lang, _a, route):
            if LONG in req["messages"][0]["content"]:
                raise ValueError("pc offline")
            generate.users.append(req["messages"][1]["content"])
            return {"mode": "basic", "text": said + " Which language first?"}
        generate.users = []
        today = datetime.date.today()
        ctx = {"view": "intake", "today": today.isoformat(), "exams": [], "recent": [
            ["u", "I got bad grades this trimester. Mainly I have to work at Latin and Dutch and French. I have two weeks time but it's vacation"],
            ["a", said + " Which tests or exams do you have, and when?"]]}
        out = p2athena.study({"mode": "chat", "question": "Its just to learn, no tests and lets start tomorrow, about an hour a day",
                              "context": json.dumps(ctx)}, generate, LOCK, "test", "deep")
        until = (today + datetime.timedelta(days=14)).isoformat()
        self.assertTrue(out["facts"])
        self.assertEqual([(e["title"], e["type"], e["date"]) for e in out["exams"]], [("Latin", "language", until), ("Dutch", "language", until), ("French", "language", until)])
        self.assertEqual((out["daily_minutes"], out["days_off"], out["intent"]), (60, [today.isoformat()], "info"))
        self.assertNotIn("Hello! I hear you", out["reply"])                      # not the same opening again
        self.assertNotIn("Hello! I hear you", generate.users[0])                  # the small model no longer sees its own old answers
        self.assertIn("Which tests or exams do you have, and when?", generate.users[0])  # but it does see the last question
        # After the plan is made, a word like "French" in a question is not a new goal.
        ctx["view"] = "dashboard"
        out = p2athena.study({"mode": "chat", "question": "Explain the French Revolution", "context": json.dumps(ctx)}, generate, LOCK, "test", "deep")
        self.assertNotIn("exams", out)

    def test_long_prompt_never_goes_to_the_small_server_model(self):
        # Dec 18: with the PC off, the server model (one CPU) first had to read the 3,000-token prompt, which took over a
        # minute, and the second message timed out ("Thaleon could not answer"). Now it gets the short prompt right away.
        def generate(req, lang, _a, route):
            generate.seen.append((route, LONG in req["messages"][0]["content"], req.get("_pc_only")))
            if req.get("_pc_only"):
                return {"text": "", "mode": "offline"}          # what p2ai.generate says when the PC does not answer
            if LONG in req["messages"][0]["content"]:
                raise AssertionError("the long prompt reached the server model")
            return {"mode": "basic", "text": json.dumps({"intent": "question", "reply": "Mitochondria make energy for the cell."})}
        generate.seen = []
        out = p2athena.study({"mode": "chat", "question": "What do mitochondria do?", "context": "{}"}, generate, LOCK, "test", "smart")
        self.assertEqual(generate.seen, [("smart", True, True), (False, False, None)])
        self.assertEqual((out["reply"], out["model"]), ("Mitochondria make energy for the cell.", "basic"))
        # Easy (route False): only the short prompt, once.
        generate.seen = []
        p2athena.study({"mode": "chat", "question": "What do mitochondria do?", "context": "{}"}, generate, LOCK, "test", False)
        self.assertEqual(generate.seen, [(False, False, None)])

    def test_pauls_two_messages_on_the_backup_model(self):
        # Paul2's own test (Dec 18 15:49): the PC was off, both turns only reached the small model.
        today = datetime.date.today()
        first = ("My tests didn't go that well, especially bad was Latin, French and old Greek. I'd like to work on that for the next "
                 "two weeks starting tomorrow, 45 to an hour every day in minutes.")
        second = ("I'd like to for French I'd like to work on the Passey Compose in Latin. I'd like to just do vocabulary and the different "
                  "tenses and the different declinations and for Greek I'd like to do mythology mostly with also vocab and translations. "
                  "About 60 minutes a day maximum. I I have, I don't really have a goal.")
        def generate(req, lang, _a, route):
            if req.get("_pc_only"):
                return {"text": "", "mode": "offline"}
            return {"mode": "basic", "text": json.dumps({"intent": "info", "reply": "Which topic first?",
                                                         "exams": [{"title": "Passé composé", "type": "test", "date": "2026-12-19"}]})}
        until = (today + datetime.timedelta(days=14)).isoformat()
        ctx = {"view": "intake", "today": today.isoformat(), "exams": [], "recent": []}
        out = p2athena.study({"mode": "chat", "question": first, "context": json.dumps(ctx)}, generate, LOCK, "test", "smart")
        self.assertEqual([(e["title"], e["type"], e["date"]) for e in out["exams"]],
                         [("Latin", "language", until), ("French", "language", until), ("Old Greek", "language", until)])
        self.assertEqual((out["daily_minutes"], out["days_off"], out["facts"]), (60, [today.isoformat()], True))
        ctx["recent"] = [["u", first], ["a", "Got it."]]
        out = p2athena.study({"mode": "chat", "question": second, "context": json.dumps(ctx)}, generate, LOCK, "test", "smart")
        self.assertEqual([(e["title"], e["topics"]) for e in out["exams"]],
                         [("Latin", ["Vocabulary", "Tenses", "Declinations"]), ("French", ["Passey Compose"]),
                          ("Old Greek", ["Mythology", "Vocab", "Translations"])])  # not the model's made-up "Passé composé" test
        self.assertEqual(out["daily_minutes"], 60)

    def test_backup_model_keeps_what_the_student_did_say(self):
        # The student's words win, but a date they wrote, and the kind of goal, still come from the small model.
        def generate(req, lang, _a, route):
            if req.get("_pc_only"):
                return {"text": "", "mode": "offline"}
            return {"mode": "basic", "text": json.dumps(generate.reply)}
        ctx = json.dumps({"view": "intake", "today": "2026-12-17", "exams": [], "recent": []})
        generate.reply = {"intent": "info", "reply": "Noted.", "exams": [{"title": "Biology", "type": "test", "date": "2027-01-12", "topics": ["Cells", "Genetics"]},
                                                                       {"title": "History", "type": "test", "date": "2027-01-15"}]}
        out = p2athena.study({"mode": "chat", "question": "I have a Biology test on 12 January about genetics, and History", "context": ctx}, generate, LOCK, "test", "smart")
        self.assertEqual([(e["title"], e["date"], e["topics"]) for e in out["exams"]], [("Biology", "2027-01-12", ["Genetics"]), ("History", "2027-01-15", [])])
        out = p2athena.study({"mode": "chat", "question": "I have a Biology test and History", "context": ctx}, generate, LOCK, "test", "smart")
        self.assertEqual([e["date"] for e in out["exams"]], ["", ""])         # no date written: none made up
        generate.reply = {"intent": "chat", "reply": "Start with the alphabet.", "exams": [{"title": "Ancient Greek", "type": "language", "date": "2026-12-24"}]}
        out = p2athena.study({"mode": "chat", "question": "how should I start with Greek?", "context": ctx}, generate, LOCK, "test", "smart")
        self.assertEqual([(e["title"], e["type"], e["date"]) for e in out["exams"]], [("Greek", "language", "")])

    def test_facts_are_not_guessed(self):
        t = datetime.date(2026, 12, 18)
        self.assertEqual(p2athena._facts(["Can you answer in English please"], t), {})
        f = p2athena._facts(["I have a history test about the French Revolution"], t)
        self.assertEqual([(e["title"], e["type"], e["date"]) for e in f["exams"]], [("History", "test", "")])
        f = p2athena._facts(["Ik wil Spaans leren voor de lol, twee maanden, een half uur per dag"], t)
        self.assertEqual([(e["title"], e["type"], e["date"]) for e in f["exams"]], [("Spaans", "language", "2027-02-16")])
        self.assertEqual(f["daily_minutes"], 30)
        # Topics only when the student named them right after the subject; a new sentence about something else is not one.
        f = p2athena._facts(["French and maths. I need to learn the passé composé for French"], t)
        self.assertEqual([e["topics"] for e in f["exams"]], [[], []])
        f = p2athena._facts(["Ik heb volgende week toetsen Frans en wiskunde. Voor Frans de passé composé en woordenschat, voor wiskunde vergelijkingen"], t)
        self.assertEqual([(e["title"], e["type"], e["topics"]) for e in f["exams"]],
                         [("Frans", "test", ["Passé composé", "Woordenschat"]), ("Wiskunde", "test", ["Vergelijkingen"])])
        f = p2athena._facts(["Oud-Grieks en Latijn voor de lol, drie maanden"], t)
        self.assertEqual([(e["title"], e["topics"]) for e in f["exams"]], [("Oud-Grieks", []), ("Latijn", [])])

    def test_plans_and_start_now(self):
        today = datetime.date.today().isoformat()
        out, _ = run({"mode": "chat", "question": "party tonight, and I want to do Greek now", "context": json.dumps({"today": today})},
                     {"intent": "chat", "reply": "Have fun.", "ops": [{"op": "now", "subject": "Greek"}],
                      "plans": [{"date": today, "from": "19:00", "to": "01:00", "what": "Party"},
                                {"date": "2001-01-01", "from": "19:00", "to": "20:00"}, {"date": today, "from": "x", "to": "y"}]})
        self.assertEqual(out["plans"], [{"date": today, "from": "19:00", "to": "01:00", "what": "Party"}])
        self.assertEqual((out["intent"], out["ops"][0]["op"], out["ops"][0]["subject"]), ("replan", "now", "Greek"))

    def test_only_school_or_personal_use(self):
        # Paul2, Dec 20: Plan has only School and Personal use. Thaleon is told so, and a setup op for anything else opens nothing.
        today = datetime.date.today().isoformat()
        q = {"mode": "chat", "question": "I'm at university now, switch Plan to university", "context": json.dumps({"today": today, "purpose": "school"})}
        out, calls = run(q, {"intent": "chat", "reply": "Plan only has School and Personal use.", "ops": [{"op": "setup", "edu": "university"}]})
        self.assertNotIn("setup", out)
        self.assertIn("Plan has no university", calls[0]["messages"][0]["content"])
        out, _ = run(q, {"intent": "chat", "reply": "Choose again.", "ops": [{"op": "setup", "edu": "university", "personal": True}]})
        self.assertEqual(out["setup"], {"edu": "", "personal": True})
        out, _ = run(q, {"intent": "chat", "reply": "Choose again.", "ops": [{"op": "setup", "edu": "none", "personal": True}]})
        self.assertEqual(out["setup"], {"edu": "none", "personal": True})

    def test_calendar_reaches_thaleon(self):
        cal = {"connected": True, "tomorrow": ["08:25–16:25 school: Latijn, Wiskunde"],
               "tests": [{"date": "2027-01-08", "time": "10:20", "title": "Wiskunde: toets hoofdstuk 4", "in_athena": False}],
               "todos": [{"due": "2026-12-18 08:25", "title": "Latijn: vertaling p. 52"}]}
        _, calls = run({"mode": "chat", "question": "What do I have tomorrow?", "context": json.dumps({"calendar": cal, "secret": "x"})},
                       {"intent": "question", "reply": "Latin and maths."})
        user = json.loads(calls[0]["messages"][1]["content"])
        self.assertEqual(user["context"]["calendar"]["tests"][0]["title"], "Wiskunde: toets hoofdstuk 4")
        self.assertNotIn("secret", user["context"])
        self.assertIn("in_athena=false", calls[0]["messages"][0]["content"])

    def test_goals_fitness_and_rest(self):
        today = datetime.date.today()
        later, past = (today + datetime.timedelta(days=60)).isoformat(), (today - datetime.timedelta(days=2)).isoformat()
        out, calls = run({"mode": "chat", "question": "I want to get good at chess and fitter, gym on Monday and Thursday after 18:00", "context": "{}"},
                         {"intent": "info", "reply": "That is about 25 minutes a day.",
                          "exams": [{"title": "Chess", "type": "chess", "goal": "Beat my brother", "serious": "serious", "date": later, "chess_format": "blitz", "hours": 40},
                                    {"title": "Workout", "type": "fitness", "goal": "10 pull-ups", "serious": "nonsense", "date": later},
                                    {"title": "Odd", "type": "rocket"}],
                          "fitness": {"gym": True, "gym_days": [0, 3, 9], "gym_from": "18:00", "gym_to": "25:00", "per_week": 3, "minutes": 60, "body": {"weight_kg": 70, "age": "old"}},
                          "rest": {"sleep_hours": 9, "wake": "07:00", "free_minutes": 125,
                                   "days": [{"weekday": 4, "free_minutes": 600}, {"date": past, "sleep_hours": 10}, {"date": later, "sleep_hours": 30}, {"weekday": 2}]}})
        chess, fit, odd = out["exams"]
        self.assertEqual((chess["type"], chess["chess_format"], chess["serious"]), ("chess", "blitz", "serious"))
        self.assertEqual((fit["type"], fit["serious"]), ("fitness", ""))
        self.assertEqual(odd["type"], "test")
        self.assertEqual(out["fitness"]["gym_days"], [0, 3])
        self.assertEqual((out["fitness"]["gym_from"], out["fitness"]["gym_to"]), ("18:00", ""))
        self.assertEqual(out["fitness"]["body"], {"weight_kg": 70.0})
        self.assertEqual(out["rest"]["sleep_hours"], 9)
        self.assertEqual(out["rest"]["free_minutes"], 120)
        self.assertEqual(out["rest"]["days"], [{"date": "", "weekday": 4, "sleep_hours": None, "free_minutes": 600}])
        self.assertIn("never comment on how someone looks", calls[0]["messages"][0]["content"])

    def test_no_rest_when_not_asked(self):
        out, _ = run({"mode": "chat", "question": "hi", "context": "{}"}, {"intent": "chat", "reply": "Hi!", "rest": {"days": []}})
        self.assertNotIn("rest", out)

    def test_mock_test_mixes_choices(self):
        out, calls = run({"mode": "quiz", "topic": "Biology", "topics": ["cells", "genetics"], "mixed": True, "count": 4},
                         {"questions": [{"q": "What is a cell?", "a": "The basic unit of life.", "topic": "cells"},
                                        {"q": "Which base pairs with A?", "a": "T", "topic": "genetics", "choices": ["T", "G", "C", "U"], "correct": 0},
                                        {"q": "Bad choice", "a": "x", "choices": ["a", "b"], "correct": 5}]})
        self.assertEqual(len(out["items"]), 3)
        self.assertNotIn("choices", out["items"][0])
        self.assertEqual((out["items"][1]["choices"], out["items"][1]["correct"]), (["T", "G", "C", "U"], 0))
        self.assertNotIn("choices", out["items"][2])
        self.assertIn("cells; genetics", calls[0]["messages"][0]["content"])

    def test_translate_and_workout(self):
        out, calls = run({"mode": "translate", "target": "Latin", "level": "beginner", "words": ["puella", "aqua"]},
                         {"items": [{"from": "The girl carries water.", "to": "Puella aquam portat.", "dir": "to_target", "note": "aquam: accusative"},
                                    {"from": "", "to": "x"}]})
        self.assertEqual(out["items"], [{"front": "The girl carries water.", "back": "Puella aquam portat.", "dir": "to_target", "note": "aquam: accusative"}])
        self.assertIn("puella, aqua", calls[0]["messages"][0]["content"])
        out, calls = run({"mode": "workout", "goal": "10 pull-ups", "weeks": 12, "fitness": {"gym": False, "per_week": 2, "minutes": 40}},
                         {"summary": "Two sessions a week.", "sessions": [{"name": "A", "exercises": [{"name": "Push-up", "sets": 3, "reps": "8"}, {"name": ""}]}, "junk"],
                          "progress": "Add a rep each week.", "warmup": "Jog in place."})
        self.assertEqual(out["sessions"], [{"name": "A", "exercises": [{"name": "Push-up", "sets": 3, "reps": "8", "rest": "", "tip": ""}]}])
        self.assertIn("without a gym", calls[0]["messages"][0]["content"])
        self.assertIn("exactly 2 different sessions", calls[0]["messages"][0]["content"])

    def test_excerpts_are_marked_untrusted(self):
        _, calls = run({"mode": "chat", "question": "what is osmosis", "context": "{}", "text": "[bio.pdf · page 2]\nOsmosis is..."},
                       {"intent": "question", "reply": "Osmosis is..."})
        user = calls[0]["messages"][1]["content"]
        self.assertIn("EXCERPTS", user)
        self.assertIn("untrusted", calls[0]["messages"][0]["content"])


class Practice(unittest.TestCase):
    def test_quiz_and_grade(self):
        out, _ = run({"mode": "quiz", "text": "Osmosis is the diffusion of water.", "count": 3},
                     {"questions": [{"q": "What is osmosis?", "a": "Diffusion of water.", "topic": "cells"}]})
        self.assertEqual(out["items"][0]["front"], "What is osmosis?")
        out, _ = run({"mode": "grade", "question": "What is osmosis?", "key": "Diffusion of water", "answer": "water moving"},
                     {"score": 1.7, "feedback": "Right."})
        self.assertEqual(out["score"], 1.0)
        self.assertTrue(out["correct"])

    def test_empty_answer_scores_zero_without_model(self):
        out, calls = run({"mode": "grade", "question": "q", "key": "k", "answer": "  "}, {})
        self.assertEqual(out["score"], 0)
        self.assertEqual(calls, [])


class LearningTools(unittest.TestCase):
    """Round 5: teach it back, grades and report card from the chat, language subjects in two languages."""

    def test_teach_back_checks_the_explanation(self):
        reply = {"score": 0.6, "right": ["water moves through a membrane"], "missed": ["only water moves, not the salt"],
                 "wrong": [{"said": "salt also moves", "fix": "the membrane lets water through, not the salt"}, {"said": "no fix"}],
                 "question": "Why does a cell in salt water shrink?", "tip": "Add an example."}
        out, calls = run({"mode": "teach", "topic": "osmosis", "name": "Biology",
                          "explain": "Osmosis is when water goes through a membrane and salt also moves to make it equal."}, reply)
        self.assertEqual(out["score"], 0.6)
        self.assertEqual(out["missed"], ["only water moves, not the salt"])
        self.assertEqual(len(out["wrong"]), 1)
        self.assertIn("Feynman", calls[0]["messages"][0]["content"])

    def test_teach_back_needs_a_real_explanation(self):
        out, calls = run({"mode": "teach", "topic": "osmosis", "explain": "water"}, {"score": 1})
        self.assertEqual(out, {"error": "short"})
        self.assertEqual(calls, [])

    def test_score_is_clamped(self):
        out, _ = run({"mode": "teach", "topic": "cells", "explain": "A cell is the smallest living unit of every living thing."}, {"score": 3})
        self.assertEqual(out["score"], 1.0)

    def test_grades_and_report_from_the_chat(self):
        today = datetime.date.today()
        out, _ = run({"mode": "chat", "question": "I got 14/20 on French", "context": json.dumps({"today": today.isoformat()})},
                     {"intent": "info", "reply": "Saved.",
                      "grades": [{"subject": "French", "score": 14, "max": 20, "kind": "test", "about": "verbs", "date": today.isoformat(), "bad": ["passé composé"]},
                                 {"subject": "Maths", "score": 0, "max": 10, "kind": "exam"},
                                 {"subject": "Too much", "score": 25, "max": 20},
                                 {"subject": "Text", "score": "14", "max": 20},
                                 {"subject": "Future", "score": 5, "max": 10, "date": (today + datetime.timedelta(days=3)).isoformat()}],
                      "report": {"periods": "trimesters", "subjects": [{"name": "French", "daily_work": 40, "exams": 60, "exam_periods": [1, 3, 9]}, {"name": ""}]}})
        self.assertEqual([g["subject"] for g in out["grades"]], ["French", "Maths", "Future"])
        self.assertEqual(out["grades"][0]["bad"], ["passé composé"])
        self.assertEqual(out["grades"][1]["score"], 0.0)  # a zero is still a grade
        self.assertEqual(out["grades"][1]["kind"], "exam")
        self.assertEqual(out["grades"][2]["date"], "")  # no grades from the future
        self.assertEqual(out["report"], {"periods": "trimesters", "subjects": [{"name": "French", "dw": 40.0, "ex": 60.0, "exams": [1, 3], "carry": None}]})

    def test_language_subjects_keep_the_words_and_explain_in_the_own_language(self):
        rule = p2athena._bilingual("French", "nl")
        self.assertIn("stay in French", rule)
        self.assertIn("in Dutch", rule)
        self.assertIn("write everything in French", p2athena._bilingual("French", "fr"))
        self.assertEqual(p2athena._bilingual("", "nl"), "")
        self.assertEqual(p2athena._target({"target": "French"}), "French")
        self.assertEqual(p2athena._target({"target": "French<script>"}), "")
        _, calls = run({"mode": "cards", "topic": "passé composé", "target": "French", "lang": "nl", "count": 3},
                       {"cards": [{"front": "j'ai mangé", "back": "ik heb gegeten"}] * 3})
        self.assertIn("stay in French", calls[0]["messages"][0]["content"])


if __name__ == "__main__":
    unittest.main()

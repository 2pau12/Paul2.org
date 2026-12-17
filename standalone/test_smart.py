"""Thaleon: direct answers, fewer refusals, files. Run with PYTHONPATH set to the unpacked server ai folder."""
import base64
import io
import unittest
import zipfile
from unittest.mock import patch

import p2ai as ai
import p2files


def minimal_pdf(pages):
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for text in pages:
        stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET"
        objs.append(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {len(objs)} 0 R >>")
        kids.append(f"{len(objs)} 0 R")
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


def office(kind):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        if kind == "docx":
            z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                       '<w:p><w:r><w:t>Exam on </w:t></w:r><w:r><w:t>Friday</w:t></w:r></w:p><w:p><w:r><w:t>Chapter 3 and 4</w:t></w:r></w:p></w:body></w:document>')
        else:
            for i, t in ((1, "Intro"), (2, "Mitosis phases"), (10, "Summary")):
                z.writestr(f"ppt/slides/slide{i}.xml", '<p:sld xmlns:p="x" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>'
                           + t + '</a:t></a:r></a:p></p:sld>')
    return base64.b64encode(buf.getvalue()).decode()


class Maths(unittest.TestCase):
    def test_easy_questions_are_exact(self):
        cases = {
            "What's 7 divided by 35?": "= 0.2",
            "what's seven divided by thirty five": "= 0.2",
            "Can you calculate 35 divided by 7 please": "= 5",
            "what is 7 divided by 35 or whatever": "= 0.2",
            "wat is zeven gedeeld door vijfendertig": "= 0.2",
            "was ist fünfunddreißig geteilt durch sieben": "= 5",
            "quanto fa sette per otto": "= 56",
            "what is half of 50": "= 25",
            "one hundred and five plus two": "= 107",
            "solve 2x + 3 = 7": "x = 2",
            "what is x if 3x - 4 = 11": "x = 5",
            "7 : 35": "= 0.2",
        }
        for q, want in cases.items():
            self.assertIn(want, ai.try_math(ai.norm(q)) or "", q)

    def test_ordinary_sentences_are_not_sums(self):
        for q in ("I have two cats and three dogs", "what are the two largest countries", "one more question",
                  "what time is it in one hour", "x^2 = 4", "what is the capital of France"):
            self.assertIsNone(ai.try_math(ai.norm(q)), q)

    def test_deep_mode_still_answers_sums_directly(self):
        r = ai.answer("what's 7 divided by 35", [], "en", pc_opt_in="deep")
        self.assertEqual(r["kind"], "calc")


class Model(unittest.TestCase):
    def run_llm(self, q, tier, **kw):
        seen = {}

        def fake(body, lang, src, use_pc):
            seen.update(body=body, use_pc=use_pc)
            return {"text": "ok", "kind": "ai", "mode": use_pc or "basic"}
        with patch.object(ai, "generate", fake), patch.object(ai, "wiki_notes", lambda q, lang="en": (None, None)):
            res = ai.ask_llm(q, kw.get("history", []), "en", use_pc=tier, files=kw.get("files"), file_names=kw.get("names"))
        return res, seen

    def test_pc_models_answer_facts_without_an_encyclopedia_hit(self):
        res, seen = self.run_llm("Who painted the Mona Lisa?", "medium")
        self.assertEqual(res["text"], "ok")
        system = seen["body"]["messages"][0]["content"]
        self.assertIn("Never say you can't help", system)
        self.assertIn("Start with the direct answer", system)
        self.assertNotIn("[UNKNOWN] alone", system)
        self.assertNotIn("look up online", system)

    def test_basic_model_stays_careful(self):
        res, seen = self.run_llm("Who painted the Mona Lisa?", False)
        self.assertEqual(res["kind"], "unknown")
        self.assertEqual(seen, {})

    def test_deep_thinks_only_when_the_question_needs_it(self):
        _, easy = self.run_llm("capital of Peru?", "deep")
        self.assertNotIn("_think", easy["body"])
        _, hard = self.run_llm("Explain why the sky is blue but sunsets are red", "deep")
        self.assertTrue(hard["body"]["_think"])
        _, smart = self.run_llm("Explain why the sky is blue but sunsets are red", "smart")
        self.assertNotIn("_think", smart["body"])

    def test_long_history_and_files_reach_the_model(self):
        hist = [{"r": "u" if i % 2 == 0 else "a", "t": f"turn {i} " + "x" * 1500} for i in range(20)]
        files = [{"name": "biology.pdf (60 pages)", "parts": ["[Page 2]\nMitochondria produce ATP."]},
                 {"name": "vocab.txt", "parts": ["hund - dog"]}]
        _, seen = self.run_llm("What do mitochondria produce?", "medium", history=hist, files=files, names=["biology.pdf", "vocab.txt"])
        msgs = seen["body"]["messages"]
        ref = next(m["content"] for m in msgs if "Reference material" in m["content"])
        self.assertIn("Mitochondria produce ATP", ref)
        self.assertIn("hund - dog", ref)
        self.assertIn("biology.pdf, vocab.txt", ref)
        self.assertEqual(sum(1 for m in msgs if m["content"].startswith("turn")), 12)
        self.assertGreater(len(msgs[-2]["content"]), 1000)
        self.assertEqual(seen["body"]["_ctx"], 16384)
        self.assertIn("files", msgs[0]["content"])

    def test_pc_answers_are_not_thrown_away(self):
        r = ai.model_answer("I don't know the exact year, but it was in the 1500s. See https://example.com for more.", "en", None, "deep")
        self.assertEqual(r["kind"], "ai")
        self.assertNotIn("http", r["text"])
        self.assertEqual(ai.model_answer("[UNKNOWN]", "en", None, "medium")["kind"], "unknown")
        self.assertEqual(ai.model_answer("I don't know.", "en", None, "basic")["kind"], "unknown")

    def test_files_go_to_the_model_but_weather_does_not(self):
        calls = []
        with patch.object(ai, "ask_model", lambda *a, **k: calls.append(a) or {"text": "m"}), \
             patch.object(ai, "weather_answer", lambda *a: {"text": "sunny"}):
            ai.answer("summarize my file", [], "en", pc_opt_in="medium", files=[{"name": "a", "parts": ["b"]}])
            self.assertEqual(len(calls), 1)
            self.assertEqual(ai.answer("weather in Paris", [], "en", files=[{"name": "a", "parts": ["b"]}])["text"], "sunny")


class Files(unittest.TestCase):
    def test_pdf_pages_are_marked(self):
        r = p2files.extract({"name": "notes.pdf", "data": base64.b64encode(minimal_pdf(["Cells are small", "Mitochondria make ATP"])).decode()})
        self.assertEqual(r.get("pages"), 2, r)
        self.assertIn("[Page 2]\nMitochondria make ATP", r["text"])

    def test_word_and_powerpoint(self):
        self.assertEqual(p2files.extract({"name": "plan.docx", "data": office("docx")})["text"], "Exam on Friday\nChapter 3 and 4")
        r = p2files.extract({"name": "bio.pptx", "data": office("pptx")})
        self.assertEqual(r["text"].split("\n\n")[1], "[Slide 2]\nMitosis phases")
        self.assertTrue(r["text"].endswith("[Slide 3]\nSummary"))

    def test_bad_files(self):
        self.assertEqual(p2files.extract({"name": "x.exe", "data": "AAAA"})["error"], "type")
        self.assertEqual(p2files.extract({"name": "x.pdf", "data": base64.b64encode(b"hello").decode()})["error"], "type")
        self.assertEqual(p2files.extract({"name": "x.docx", "data": base64.b64encode(b"PK no zip").decode()})["error"], "type")
        self.assertEqual(p2files.extract({"name": "x.pdf", "data": "not base64!!"})["error"], "type")


if __name__ == "__main__":
    unittest.main()

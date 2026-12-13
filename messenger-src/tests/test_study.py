"""Run against the unpacked server's ai directory. No PC or user data needed."""
import base64
import unittest
from unittest.mock import patch
import p2ai

class Study(unittest.TestCase):
    def setUp(self):
        self.body = dict(owner="demo",q="Check this",lang="nl",history=[dict(r="u",t="math")],
                         study=dict(format="pdf",file=base64.b64encode(b"%PDF-").decode()))
    @patch.object(p2ai, "PC_IP", "10.77.38.2")
    @patch.object(p2ai, "pc_reply", return_value="OK")
    def test_isolation(self, reply):
        with patch("subprocess.run") as run:
            from types import SimpleNamespace
            run.side_effect=[SimpleNamespace(stdout=output) for output in (b"Pages: 2", b"\xff\xd8one", b"\xff\xd8two")]
            self.body["study"]["ref"]=base64.b64encode(b"\xff\xd8reference").decode()
            result=p2ai.study(self.body)
            self.assertEqual(result["part"],1)
            self.assertEqual(result["total"],2)
            with self.assertRaises(ValueError):
                p2ai.study(dict(owner="other",next=result["next"]))
            last=p2ai.study(dict(owner="demo",next=result["next"]))
            self.assertNotIn("next",last)
            self.assertEqual(last["part"],2)
            self.assertFalse(p2ai._docs)
            self.assertIn("2",run.call_args.args[0])
            msgs=reply.call_args.args[0]
            self.assertEqual(msgs[1]["content"],"math")
            self.assertEqual(len(msgs[-1]["images"]),2)
            self.body["study"]=dict(format="text",file="other")
            p2ai.study(self.body)
            self.assertNotIn("images",reply.call_args.args[0][-1])
    @patch.object(p2ai, "PC_IP", "10.77.38.2")
    def test_invalid(self):
        self.body["study"]["file"]="AAAA"
        with self.assertRaises(ValueError):
            p2ai.study(self.body)
        self.assertFalse(p2ai.pc_slot.locked())

    @patch.object(p2ai, "PC_IP", "mock")
    @patch.object(p2ai, "try_pc", return_value="Saturn")
    def test_thread_context(self, model):
        with patch.object(p2ai,"wiki_notes") as wiki:
            p2ai.answer("What is my favourite planet?",[dict(r="u",t="Hi")],"en",
                        pc_opt_in=True,memory=["My favourite planet is Saturn."])
            wiki.assert_not_called()
            self.assertIn("Saturn",str(model.call_args))
            p2ai.answer("What is my favourite planet?",[dict(r="u",t="Hi")],"en",
                        pc_opt_in=True,memory=[])
            self.assertNotIn("Saturn",str(model.call_args))

    def test_full_text(self):
        text = "a"*12000+"last line"
        parts=list(p2ai.document_parts(dict(format="txt64",file=base64.b64encode(text.encode()).decode())))
        self.assertEqual(len(parts),3)
        self.assertEqual("".join(p[2] for p in parts),text)

if __name__=="__main__":
    unittest.main()

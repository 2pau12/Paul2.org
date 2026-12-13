"""Run against the unpacked server's ai directory. No PC or user data needed."""
import base64
import unittest
from unittest.mock import patch
import p2ai

class Study(unittest.TestCase):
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


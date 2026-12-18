"""Run against the ai directory unpacked from p2server.tgz. No external calls."""
import json
import threading
import time
import unittest
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

import p2ai as ai

ai_original_connection = ai.PCConnection


class Stub(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['content-length'])))
        self.server.calls.append((self.path, body, self.headers.get('Authorization')))
        if self.path == '/api/chat':
            if self.server.mode == 'disconnect':
                return
            if self.server.mode == 'stall':
                time.sleep(0.7)
                return
            if self.server.mode == 'nomodel' and body['model'] != 'qwen3:8b':
                self.send_response(404)
                self.end_headers()
                self.wfile.write(json.dumps({'error': 'model "%s" not found, try pulling it first' % body['model']}).encode())
                return
            status, data = {
                'ok': (200, {'message': {'content': '**PC**'}, 'done': True}),
                'nomodel': (200, {'message': {'content': '**PC**'}, 'done': True}),
                'empty': (200, {'message': {'content': '  '}, 'done': True}),
                'partial': (200, {'message': {'content': 'partial'}, 'done': False}),
                'missing': (404, {}),
                'bad': (200, None)
            }[self.server.mode]
        else:
            status, data = 200, {'choices': [{'message': {'content': 'basic'}}]}
        self.send_response(status)
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())


class Routing(unittest.TestCase):
    def setUp(self):
        ai.p2more.H = ai.p2facts.H = ai
        self.server = srv = ThreadingHTTPServer(('127.0.0.1', 0), Stub)
        srv.calls = []
        srv.mode = 'ok'
        threading.Thread(target=srv.serve_forever, args=(.02,), daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        opts = patch.multiple(ai, PC_IP='10.77.38.2', PC_LIMIT=.3,
                              LLM_URL='http://127.0.0.1:%s/v1/chat/completions' % srv.server_port,
                              LLM_KEY='test-only', wiki_notes=lambda *a: (None, None),
                              PCConnection=lambda host, port, timeout: HTTPConnection(
                                  '127.0.0.1', srv.server_port, timeout=timeout))
        opts.start()
        self.addCleanup(opts.stop)

    def ask(self, owner=True):
        return ai.answer('Explain how a rainbow forms', [], 'en', owner_preview=owner)['text']

    def test_standalone_choice(self):
        def ask(**opts):
            return ai.answer("Explain how rainbows form", [], "en", owner_preview=True, **opts)["mode"]
        self.assertEqual(ask(), "pc")
        self.assertEqual(ask(pc_opt_in=False), "basic")
        self.assertEqual(ask(pc_opt_in=True), "pc")
        self.server.mode = "disconnect"
        self.assertEqual(ask(pc_opt_in=True), "basic")

    def test_messenger_modes(self):
        def route(enabled):
            return ai.answer("Explain how rainbows work", [], "en", pc_opt_in=enabled)["mode"]
        self.assertEqual(route(False), "basic")
        self.assertEqual(route(True), "pc")
        self.server.mode = "disconnect"
        self.assertEqual(route(True), "basic")
        self.server.mode = "ok"
        self.assertEqual(route(True), "pc")
        self.assertEqual(route(False), "basic")

    def test_isolation_and_recovery(self):
        self.assertEqual(self.ask(False), 'basic')
        self.assertEqual(self.ask(), 'PC')
        self.assertEqual(self.server.calls[-1][1]['model'], 'qwen3:8b')
        self.assertIsNone(self.server.calls[-1][2])
        for mode in ('disconnect', 'missing', 'bad', 'empty', 'partial'):
            self.server.mode = mode
            self.assertEqual(self.ask(), 'basic')
            self.assertEqual(self.server.calls[-2][1]['messages'], self.server.calls[-1][1]['messages'])
            self.server.mode = 'ok'
            self.assertEqual(self.ask(), 'PC')
        self.assertEqual(self.ask(False), 'basic')

    def test_disabled_or_wrong_address(self):
        for addr in ('', 'invalid', '192.168.1.1', '100.90.80.70', '10.77.38.3'):
            with patch.object(ai, 'PC_IP', addr):
                self.assertEqual(self.ask(), 'basic')
        self.assertFalse(any(c[0] == '/api/chat' for c in self.server.calls))

    def test_wireguard_only(self):
        with patch.object(ai, 'PCConnection', ai_original_connection), patch.object(ai.socket, 'socket') as sock:
            conn = ai.PCConnection('10.77.38.2', 11435, timeout=1.5)
            sock.return_value.setsockopt.side_effect = OSError('interface down')
            with self.assertRaises(OSError):
                conn.connect()
            sock.return_value.setsockopt.assert_called_once_with(
                ai.socket.SOL_SOCKET, ai.socket.SO_BINDTODEVICE, b'wg-thaleon\0')
            sock.return_value.connect.assert_not_called()

    def study(self, pc_only=True):
        body = {"_study": True, "_pc_only": pc_only, "model": "local", "max_tokens": 50,
                "messages": [{"role": "system", "content": "You are Thaleon, a conversational study coach."}, {"role": "user", "content": "hi"}]}
        return ai.generate(body, "en", None, "smart")

    def test_athena_long_prompt_only_on_the_pc(self):
        self.assertEqual(self.study()["mode"], "smart")
        self.assertEqual(self.server.calls[-1][1]["keep_alive"], "30m")       # the model stays loaded between messages
        self.server.mode = "disconnect"
        self.assertEqual(self.study(), {"text": "", "mode": "offline"})        # Athena then sends the short prompt to the server
        self.assertFalse(any(c[0] != "/api/chat" for c in self.server.calls))
        self.assertEqual(self.study(pc_only=False)["mode"], "basic")

    def test_missing_model_uses_the_installed_one(self):
        # Athena's default tier is Smart (qwen3.5:9b); the PC setup only pulls qwen3:8b.
        self.server.mode = "nomodel"
        with patch.dict(ai.pc_state, missing={}):
            self.assertEqual(self.study()["mode"], "medium")
            self.assertEqual([c[1]["model"] for c in self.server.calls], ["qwen3.5:9b", "qwen3:8b"])
            self.assertEqual(self.study()["mode"], "medium")                  # no second try of the missing model
            self.assertEqual([c[1]["model"] for c in self.server.calls][2:], ["qwen3:8b"])
            self.assertEqual(ai.answer("Explain how rainbows work", [], "en", pc_opt_in=True)["mode"], "pc")

    def test_slow_pc_is_skipped_for_a_while(self):
        self.server.mode = "stall"
        with patch.object(ai, "pc_wait", lambda *a: .3), patch.dict(ai.pc_state, slow_until=0.0):
            self.assertEqual(self.study()["mode"], "offline")
            n = len(self.server.calls)
            start = time.monotonic()
            self.assertEqual(self.study()["mode"], "offline")                  # no second wait for the same slow PC
            self.assertLess(time.monotonic() - start, .1)
            time.sleep(.5)
            self.assertEqual(len(self.server.calls), n)
            self.assertEqual(self.ask(), "basic")                              # the messenger still tries the PC itself
            self.assertEqual(len(self.server.calls), n + 2)
            self.server.mode = "ok"
            ai.pc_state["slow_until"] = 0.0
            self.assertEqual(self.study()["mode"], "smart")

    def test_timeout(self):
        self.server.mode = 'stall'
        start = time.monotonic()
        self.assertEqual(self.ask(), 'basic')
        self.assertLess(time.monotonic() - start, .65)


if __name__ == '__main__':
    unittest.main()

"""People first: News background work never makes a person wait.
Run from the unpacked server's ai/ folder: PYTHONPATH=. python3 thaleon-priority.py
Paul2, Dec 20: "Thaleon took too long" when asking Plan to drop two subjects while News summaries ran on the PC."""
import json, socket, threading, time, urllib.request
from http.server import ThreadingHTTPServer
import p2ai

# 1. A background answer on the PC is cut off as soon as a person asks something.
def slow_pc(messages, tokens, study=False, tier=True, think=False, ctx=8192, model=None, holder=None):
    a, b = socket.socketpair()
    holder["sock"] = a
    slow_pc.sock = a
    if not a.recv(10):          # returns b"" once the socket is shut down
        raise OSError("connection closed")
    return "never"
p2ai.pc_reply = slow_pc
p2ai.people["n"] = 0
t = threading.Timer(0.6, lambda: p2ai.person_waiting(1)); t.start()
t0 = time.monotonic()
assert p2ai.try_pc([{"role": "user", "content": "summary"}], 100, background=True) is None
assert time.monotonic() - t0 < 3, "background work stops within a second or two"
assert not p2ai.pc_slot.locked(), "the PC is free again"
p2ai.person_waiting(-1)

# 2. Background requests wait until nobody asked anything for a few minutes; a person's request is never refused for it.
srv = ThreadingHTTPServer(("127.0.0.1", 0), p2ai.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
def post(path, body):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (srv.server_address[1], path), json.dumps(body).encode(), {"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)
p2ai.people["at"] = time.monotonic()
assert post("/keryx", {"report": "a" * 20}) == {"error": "busy"}
assert post("/feed", {"translate": "a" * 20, "lang": "en", "background": True}) == {"error": "busy"}
assert p2ai.background_request("/keryx", {"report": "x"}) and not p2ai.background_request("/keryx", {"question": "x"})
assert p2ai.person_request("/ask", {}) and p2ai.person_request("/feed", {"translate": "x"}) and not p2ai.person_request("/feed", {"mode": "top"})
p2ai.people["at"] = time.monotonic() - p2ai.BACKGROUND_QUIET - 1
assert p2ai.background_allowed()
srv.shutdown()

# 3. Background work uses the model the person used last (no model swap on the PC when they come back).
seen = []
p2ai.try_pc = lambda messages, tokens, study, tier, think, ctx, background=False: seen.append((tier, background)) or None
p2ai.pc_state["tier"], p2ai.pc_state["tier_at"] = "", 0.0
p2ai.generate({"messages": [{"role": "user", "content": "x"}], "max_tokens": 10, "_pc_only": True}, "en", None, "smart")
p2ai.generate({"messages": [{"role": "user", "content": "x"}], "max_tokens": 10, "_pc_only": True, "_background": True}, "en", None, "medium")
assert seen == [("smart", False), ("smart", True)], seen

print("Background News work yields to people and uses their model")

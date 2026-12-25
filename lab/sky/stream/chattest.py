# plays YouTube on this computer: does the right town come out, once, and what does a day cost?
import http.server, threading, os, json, time
S = {'n': 0, 'msgs': [], 'viewers': 3}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def do_GET(s):
        p = s.path; S['n'] += 1
        if '/playlistItems' in p: j = {'items': [{'contentDetails': {'videoId': v}} for v in ('old', 'now')]}
        elif '/videos' in p: j = {'items': [{'id': 'old'}, {'id': 'now', 'liveStreamingDetails': {'activeLiveChatId': 'C', 'concurrentViewers': str(S['viewers'])}}]}
        else: m, S['msgs'] = S['msgs'], []; j = {'nextPageToken': 'x', 'items': [{'snippet': {'displayMessage': t}} for t in m]}
        b = json.dumps(j).encode(); s.send_response(200); s.end_headers(); s.wfile.write(b)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8199), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
os.environ['YT_API'] = 'http://127.0.0.1:8199'; os.environ['no_proxy'] = '127.0.0.1'
import chat; real = time.sleep; clock = [time.time()]; chat.time = type('T', (), {'time': staticmethod(lambda: clock[0]), 'sleep': staticmethod(lambda x: clock.__setitem__(0, clock[0] + x)), 'strftime': time.strftime, 'gmtime': time.gmtime})
out = []; c = chat.Chat('K', 'UCabc', chat.Towns(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'cities.txt')), out.append)
S['msgs'] = ['Oslo']; c.once(); S['msgs'] = ['Berlin', 'spam http://x.y', 'berlin', 'fly to Rome please', 'hi']; c.once(); print([o[0] for o in out], 'wanted: Berlin, Rome')
c.used = 0; c.day = None; a = clock[0]; used = 0; m = 0; clock[0] += c.left() + 5
c.once(); d = c.day; a = clock[0]; reads = 0
while c.day == d and clock[0] - a < 86000: u = c.used; clock[0] += c.once(); used = max(used, c.used)
print('a day with viewers all the time costs', used, 'of 10000')
S['viewers'] = 0; clock[0] = a + 86500; c.once(); d = c.day; a = clock[0]; used = 0
while c.day == d and clock[0] - a < 86000: clock[0] += c.once(); used = max(used, c.used)
print('a day without viewers', used)

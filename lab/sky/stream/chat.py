"""Towns that viewers type into the chat of the stream. Only the name of a town out of our own list ever reaches the picture, never the words or the name of a viewer, and nothing is kept.

YouTube gives 10,000 points a day for free. Looking whether somebody is watching costs 1, reading the chat 5: so the chat is only read while somebody is there."""
import json, os, re, sys, threading, time, unicodedata, urllib.parse, urllib.request
API = os.environ.get('YT_API', 'https://www.googleapis.com/youtube/v3'); DAY = 9000
def plain(x): return re.sub(r'\s+', ' ', re.sub(r"[^\w ]", ' ', ''.join(c for c in unicodedata.normalize('NFKD', x.lower().replace('ß', 'ss').replace('ø', 'o').replace('ł', 'l').replace('đ', 'd').replace('ı', 'i')) if not unicodedata.combining(c)))).strip()
NOT = set('nice hi hey hello hallo hola ola salut ciao servus lol lmao wow cool yes no ok okay love bot good live test what why who how when where the this that plane planes space rocket sky music song chat stream best amazing beautiful great thanks thank you please bye mars moon sun sub like first man bro god help same true real fake why not haha of is it a an my me us we he she'.split())
LEAD = re.compile(r'^(?:(?:can|could|you|please|pls|plz|show|me|us|go|fly|take|to|over|the|sky|in|at|around|town|city|now|next|do|try|zeig|bitte|nach|montre|vers|toon|naar|arata|la|a)\s+)+'); TAIL = re.compile(r'(?:\s+(?:please|pls|plz|bitte|svp|now|next|thanks))+$')
ALSO = {'new york': 'New York City', 'nyc': 'New York City', 'ny': 'New York City', 'antwerpen': 'Antwerp', 'anvers': 'Antwerp', 'bruxelles': 'Brussels', 'brussel': 'Brussels', 'den haag': 'The Hague', 'la': 'Los Angeles', 'sf': 'San Francisco', 'vegas': 'Las Vegas', 'dc': 'Washington', 'washington dc': 'Washington', 'philly': 'Philadelphia', 'wien': 'Vienna', 'praha': 'Prague', 'roma': 'Rome', 'milano': 'Milan', 'lisboa': 'Lisbon', 'warszawa': 'Warsaw', 'kobenhavn': 'Copenhagen'}
class Towns:
    def __init__(s, path):
        s.of = {}; s.main = {}
        for l in open(path, encoding='utf8'):  # the largest first, so that Paris is the one in France
            q = l.rstrip('\n').split('|')
            if len(q) < 4 or not q[1].isupper(): continue
            t = q[0], q[1], float(q[2]), float(q[3]); s.main.setdefault(plain(q[0]), t)
            for a in (q[4].split(',') if len(q) > 4 else []):
                a = plain(a)
                if len(a) > 3 or not a.isascii(): s.of.setdefault(a, t)
    def find(s, words):
        if len(words) > 60: return None
        told = bool(LEAD.match(plain(words) + ' x')) and len(plain(words).split()) > 1
        for x in (words, re.split(r'[,(/!?.]', words)[0]):
            x = plain(x)
            for y in (x, TAIL.sub('', x), TAIL.sub('', LEAD.sub('', x))):
                if y in ALSO and plain(ALSO[y]) in s.main: return s.main[plain(ALSO[y])]
                if len(y) < 3 and y.isascii() or y in NOT and not (told and y == 'nice'): continue
                t = s.main.get(y) or s.of.get(y)
                if t: return t
        return None
class Chat(threading.Thread):
    def __init__(s, key, channel, towns, ask):
        super().__init__(daemon=True); s.key, s.channel, s.towns, s.ask = key, channel, towns, ask; s.used = 0; s.day = None; s.chat = s.video = None; s.page = None; s.last = {}; s.people = 0
    def new_day(s):  # the day of the points begins at midnight in California
        d = time.strftime('%j', time.gmtime(time.time() - 8 * 3600))
        if d != s.day: s.day, s.used = d, 0
    def get(s, what, cost, **q):
        s.new_day()
        s.used += cost; return json.loads(urllib.request.urlopen(f'{API}/{what}?' + urllib.parse.urlencode({**q, 'key': s.key}), timeout=20).read())
    def seek(s):  # the stream that is on the air: a live video stands among the newest ones of the channel
        ids = [x['contentDetails']['videoId'] for x in s.get('playlistItems', 1, part='contentDetails', maxResults=15, playlistId='UU' + s.channel[2:]).get('items', [])]; s.look(ids)
    def look(s, ids):
        s.chat, old = None, s.chat
        for v in s.get('videos', 1, part='liveStreamingDetails', id=','.join(ids)).get('items', []) if ids else []:
            l = v.get('liveStreamingDetails') or {}
            if l.get('activeLiveChatId'):
                s.video, s.chat, s.people = v['id'], l['activeLiveChatId'], int(l.get('concurrentViewers') or 0)
                if s.chat != old: s.page = None
                return
        s.video = None
    def left(s): return 86400 - (time.time() - 8 * 3600) % 86400
    def read(s):
        j = s.get('liveChat/messages', 5, liveChatId=s.chat, part='snippet', maxResults=200, **({'pageToken': s.page} if s.page else {})); new = s.page is not None; s.page = j.get('nextPageToken')
        if not new: return  # what was there before we came isn't answered any more
        for m in j.get('items', []):
            t = s.towns.find((m.get('snippet') or {}).get('displayMessage') or ''); now = time.time()
            if t and now - s.last.get(t[:2], 0) > 1200: s.last[t[:2]] = now; s.ask(t)
    def once(s):  # -> how long to wait
        s.new_day()
        if s.used > DAY: return 600
        if not s.video: s.seek()
        else: s.look([s.video])
        if not s.chat: return 300
        if not s.people: return 60
        reads = max(0, DAY - s.used - s.left() / 60) / 5; gap = max(20, min(180, s.left() / max(1, reads))) ; end = time.time() + 60
        while time.time() < end: s.read(); time.sleep(gap)
        return 0
    def run(s):
        while True:
            try: w = s.once()
            except Exception as e: print('chat', re.sub(r'key=[^&\s]+', '', repr(e)), file=sys.stderr, flush=True); w = 120
            time.sleep(w)
if __name__ == '__main__':  # chat.py cities.txt : tries out a list of messages
    T = Towns(sys.argv[1])
    for a in ALSO: plain(ALSO[a]) in T.main or print('not in the list', ALSO[a])
    for w, want in {'Berlin': 'Berlin', 'berlin please': 'Berlin', 'fly to New York': 'New York City', 'münchen': 'Munich', 'MUENCHEN!!': 'Munich', 'bucuresti': 'Bucharest', 'Paris, France': 'Paris', 'nice': None, 'fly to nice': 'Nice', 'hi': None, 'what is this': None, 'show me Tokyo pls': 'Tokyo', '東京': 'Tokyo', 'this is so cool': None, 'cluj-napoca': 'Cluj-Napoca', 'Gent': 'Gent', 'antwerpen': 'Antwerp', 'visit www.x.com': None, 'москва': 'Moscow', 'London 🇬🇧': 'London', 'love': None, 'La Paz': 'La Paz', 'can you show me sao paulo': 'São Paulo', 'you suck': None, 'los angeles': 'Los Angeles', 'nyc': 'New York City', 'lol': None}.items():
        t = T.find(w); (t and t[0]) == want or print('?? ', repr(w), t and t[:2])

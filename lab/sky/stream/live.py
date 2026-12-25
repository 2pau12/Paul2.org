"""The stream without an end, from the sky as it is now. live.py OUT W H FPS KBPS [SECONDS]   OUT: a file or rtmp://...  (or the word KEY: the address is read from the environment, STREAM_TO)

Three things run side by side: this program draws AHEAD seconds in advance, one ffmpeg packs the pictures and the music, a second one sends them off at the right speed.
A helper thread looks up the planes and gets the next scene ready. Without an answer from the server the stream goes on with what needs none."""
import ctypes, gc, sys, os, threading, time, random, subprocess, traceback, collections, glob
import run
from film import *
AHEAD = 12
# places with many planes and good reception; the third number: about how far they are spread
AREAS = [(50.5, 6), (48.5, 2), (52, 0), (41, 2), (45, 10), (40, 33), (26, 54), (24.5, 47), (35, 138), (33.5, 131), (37, 127), (19.5, 73), (28, 77), (2, 103), (13.5, 101), (22.5, 114), (-33.5, 151), (-37, 145), (40.5, -74), (33.7, -84.4), (41.8, -87.8), (32.8, -97), (34, -118), (37.6, -122), (47.4, -122), (43.6, -79.4), (19.4, -99), (25.8, -80.3), (4.7, -74), (-23.5, -46.6), (-34.6, -58.4), (-26, 28), (30, 31), (59.5, 18), (55.6, 12.6), (38, 23.8), (44.4, 26.1), (52.2, 21), (40.4, -3.7), (38.7, -9.1)]
TOWNS = ['London', 'Paris', 'New York City', 'Tokyo', 'Istanbul', 'Madrid', 'Barcelona', 'Rome', 'Berlin', 'Amsterdam', 'Brussels', 'Bucharest', 'Vienna', 'Athens', 'Lisbon', 'Dublin', 'Stockholm', 'Copenhagen', 'Warsaw', 'Los Angeles', 'Chicago', 'Miami', 'Toronto', 'Mumbai', 'Delhi', 'Singapore', 'Bangkok', 'Hong Kong', 'Seoul', 'Sydney', 'Melbourne', 'Dubai', 'Cairo', 'Johannesburg', 'São Paulo', 'Buenos Aires', 'Mexico City', 'San Francisco', 'Seattle', 'Atlanta', 'Dallas', 'Milan', 'Munich', 'Zürich', 'Osaka']
FAMOUS = [(20580, 'Hubble', ['The famous space telescope,', 'up there since 1990.'], 'hubble', 'You are flying with'), (48274, 'Tiangong', ['The Chinese space station.', 'People live on board.'], 'tiangong', 'You are flying with')]
ORDER = ['plane', 'station', 'plane', 'town', 'rocket', 'plane', 'named', 'town', 'everything']
class Live(Program):
    def __init__(s, show, now):
        s.show, s.now, s.parts, s.step, s.lately = show, now, [], 0, collections.deque(maxlen=14); s.asked = collections.deque(); s.stop = False; s.next_track = 0; s.load(True); s.world = now
        first = Everything(16, (25, light_lon(now))); first.t0 = now; first.prepare(show, now); s.parts.append([now, now + first.secs, first, None]); s.base = 0; threading.Thread(target=s.helper, daemon=True).start()
    def wish(s, town):  # out of the chat
        if len(s.asked) < 12 and town not in s.asked: s.asked.append(town)
    def load(s, must=False):
        try: b = sky.get('/live/sats.gz', True); s.show.sats = sky.Sats(b); s.show.crew = sky.get('/live/crew.json'); s.show.rockets = sky.get('/live/launches.json')['list']; s.loaded = time.time()
        except Exception as e:
            print('data', e, file=sys.stderr, flush=True); s.loaded = time.time() - 3000  # again in ten minutes
            if must: raise
        s.show.earth(s.now); s.world = s.now
    def get(s, i): return s.parts[i][2]
    # ---- the helper: one scene ahead
    def helper(s):
        while not s.stop:
            try:
                if len(s.parts) - 1 > s.current(): time.sleep(.2); continue
                if time.time() - s.loaded > 3600: s.load()
                elif s.now - s.world > 900: s.show.earth(s.now); s.world = s.now
                last = s.parts[-1]; sc = s.make(last); cut = sc.cut or last[2].cut; t = max(last[1], s.now + 2 * s.FADE) + (0 if cut else 5.); last[1] = t - (0 if cut else 5.)
                sc.t0 = t; last[2].next = 'Next: ' + sc.name; last[2].till = last[1]; s.parts.append([t, t + sc.secs, sc, None]); tidy()
            except Exception: traceback.print_exc(); sys.stderr.flush(); time.sleep(3)
    def current(s): return max(k for k, p in enumerate(s.parts) if p[0] <= s.now + 1e-6)
    def make(s, last):
        begin = last[1] + 5
        if s.asked:
            sc = s.town(s.asked.popleft(), True, begin)
            if sc: return sc
        for _ in range(len(ORDER)):
            kind = ORDER[s.step % len(ORDER)]; s.step += 1
            try:
                sc = getattr(s, 'a_' + kind)(begin)
                if sc: return sc
            except Exception as e: print(kind, repr(e), file=sys.stderr, flush=True)
        sc = Everything(24, (random.uniform(-10, 40), light_lon(begin))); sc.prepare(s.show, begin); return sc
    def ready(s, sc, t): sc.t0 = t; sc.prepare(s.show, t); return sc
    def a_plane(s, t):
        L_ = [a for a in AREAS if a not in s.lately]; random.shuffle(L_); L_.sort(key=lambda a: light(t, *a) < 0)  # rather where it is day, but not only
        for at in (L_[:2] if random.random() < .75 else L_[-2:]):
            s.lately.append(at); P = L(sky.planes(*at)); P.mid = at; p = long_one(P, t, [])
            if not p: continue
            s.track(p)
            if not (p.a and p.b) or p.left(t) < 250: continue
            p.more = lambda: None; return s.ready(PlaneScene(p, P, 42), t)
    def track(s, p):  # the way it came: only four times an hour, because the visitors of the site need the same small share of requests (420 a day)
        if time.time() < s.next_track: return
        try:
            s.next_track = time.time() + 960
            if (sky.get('/now/status').get('asked_today') or {}).get('adsb.lol', 999) < 300: p.more()
        except Exception as e: print('no track', repr(e), file=sys.stderr, flush=True)
    def town(s, n, asked, t):
        P = L(sky.planes(n[2], n[3])); P.mid = n[2], n[3]
        if not P and not asked: return None
        return s.ready(Town(n, P, asked, 32), t)
    def a_town(s, t):
        L_ = [n for w in TOWNS for n in [next((x for x in s.show.towns if x[0] == w), None)] if n and w not in s.lately]; random.shuffle(L_); L_.sort(key=lambda n: light(t, n[2], n[3]) < -2); sc = None
        for n in L_[:2]:
            s.lately.append(n[0]); sc = s.town(n, False, t) or sc
            if sc and len(sc.list) > 1: break
        return sc
    def good(s, i, t): la, lo = [float(q) for q in latlon(s.show.sats.where(i, t + 15)[0])]; return light(t, la, lo) + (0 if any(w in s.show.below.at(la, lo) for w in ('Ocean', 'Sea')) else 40)
    def a_station(s, t):
        S = s.show.sats; i = S.index.get(25544)
        return s.ready(Station(i, 'iss', 34), t) if i is not None and s.good(i, t) > 0 else s.a_named(t)
    def a_named(s, t):
        S = s.show.sats; L_ = [(S.name.index(k), FUNNY[k], SPIRE, 'lemur', 'A real satellite with this name') for k in FUNNY if k in S.name] + [(S.index[i], *r) for i, *r in FAMOUS if i in S.index]
        L_ = sorted((x for x in L_ if x[1] not in s.lately), key=lambda x: -min(70, s.good(x[0], t)) - random.random() * 30)
        if not L_: return None
        i, title, story, pic, tag = L_[0]; s.lately.append(title); sc = Named(i, title, story, pic, 24); sc.tag = tag; sc.name = 'a satellite with a funny name' if pic == 'lemur' else title; return s.ready(sc, t)
    def a_rocket(s, t):
        l = next((l for l in sorted(s.show.rockets, key=lambda l: l['t']) if l['t'] / 1000 > t + 40 and l['exact'] in ('SEC', 'MIN')), None); return s.ready(Rocket(l, 24), t) if l else None
    def a_everything(s, t): return s.ready(Everything(22, (random.uniform(-15, 40), light_lon(t))), t)
    # ---- the pictures
    def picture(s, t):
        s.now = t; i = s.current()
        if i == len(s.parts) - 1 and t > s.parts[i][1] - .8: s.parts[i][1] = t + 1; s.parts[i][2].till = t + 1  # the next one isn't ready: stay a little
        for k in range(i - 1):
            if s.parts[k][2] is not None and len(s.parts) > 3: s.parts[k][2] = s.parts[k][3] = None
        return s.frame(t)
def tidy():  # gives memory that isn't needed any more back to the computer
    gc.collect()
    try: ctypes.CDLL('libc.so.6').malloc_trim(0)
    except (OSError, AttributeError): pass
def light_lon(t): return sun(t)[1] + random.choice((-1, 1)) * random.uniform(15, 50)  # a side that is mostly in the light
def songs(folder, secs):  # the music as one endless list; the pieces are already packed (music.sh)
    all_ = sorted(glob.glob(folder + '/*.m4a')); L_ = [x for _ in range(1000) for x in random.sample(all_, len(all_))]; p = '/tmp/oradaro_songs.txt'  # ffmpeg can't begin such a list anew: so it is long enough for a year
    with open(p, 'w') as f: f.write('ffconcat version 1.0\n' + ''.join(f"file '{x}'\n" for x in L_)); return p
class Out:
    """Sends the packed stream off, and tries again when the line breaks. Meanwhile the drawing goes on."""
    def __init__(s, to, rate): s.to, s.rate, s.box, s.more, s.breaks, s.p, s.done, s.up = to, rate, collections.deque(), threading.Condition(), 0, None, False, 0; s.t = threading.Thread(target=s.run, daemon=True); s.t.start()
    def open(s):
        net = s.to.startswith('rtmp'); s.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', *(['-re'] if net or os.environ.get('REAL') else []), '-f', 'mpegts', '-i', '-', '-c', 'copy', *(['-bsf:a', 'aac_adtstoasc', '-f', 'flv', '-flvflags', 'no_duration_filesize', '-rw_timeout', '15000000'] if net else ['-f', 'null'] if s.to == '/dev/null' else []), s.to], stdin=subprocess.PIPE, stderr=subprocess.PIPE); s.up = time.time(); threading.Thread(target=s.hear, args=(s.p,), daemon=True).start()
    def hear(s, p):  # the address holds the key: it never gets into a log
        for l in p.stderr:
            if b'h264' in l or b'Last message' in l: continue  # after a break it begins in the middle of a picture
            print('out:', l.decode('utf8', 'replace').strip().replace(s.to, '(address)').replace(s.to.rsplit('/', 1)[-1], '(key)')[:300], file=sys.stderr, flush=True)
    def give(s, b):
        with s.more:
            s.box.append(b)
            while s.waits() > s.rate * 40: s.box.popleft()  # 40 seconds: more isn't wanted any longer
            s.more.notify()
    def waits(s): return sum(map(len, list(s.box)))
    def run(s):
        s.open()
        while True:
            with s.more:
                while not s.box: s.more.wait()
                b = s.box.popleft()
            if not b: s.p.stdin.close(); s.p.wait(); s.done = True; return
            try: s.p.stdin.write(b)
            except OSError:
                s.breaks += 1; print('the line broke, number', s.breaks, file=sys.stderr, flush=True); s.p.kill(); s.p.wait(); time.sleep(3 if time.time() - s.up > 60 else 20)
                with s.more:
                    while s.waits() > s.rate * AHEAD: s.box.popleft()  # not further behind than before
                s.open()
class Whole:  # MB in use by this program and its ffmpegs together, looked at every half second: the service may have 800
    now = most = 0
    def watch():
        while True:
            w = run.cgroup('memory.stat').split()
            if 'anon' in w: Whole.now = int(w[w.index('anon') + 1]) >> 20; Whole.most = max(Whole.most, Whole.now)
            time.sleep(.5)
def main(out, W, H, fps, kbps, secs=None):
    if out == 'KEY': out = os.environ['STREAM_TO']
    show = Show(W, H, fps, REPO, GROUND); base = time.time() + AHEAD; P = Live(show, base); base = time.time() + AHEAD; P.parts[0][0] = P.parts[0][2].t0 = base; P.parts[0][1] = base + P.parts[0][2].secs; P.now = base; music = songs(os.environ.get('MUSIC', os.path.join(os.path.dirname(GROUND), 'm4a')), secs)
    if os.environ.get('YT_KEY') and os.environ.get('YT_CHANNEL'): import chat; show.chat = True; chat.Chat(os.environ['YT_KEY'], os.environ['YT_CHANNEL'], chat.Towns(REPO + '/data/cities.txt'), P.wish).start()
    pack = subprocess.Popen(['ffmpeg', '-v', 'error', '-thread_queue_size', '64', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-thread_queue_size', '64', '-f', 'concat', '-safe', '0', '-i', music, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', os.environ.get('PRESET', 'superfast'), '-b:v', f'{kbps}k', '-maxrate', f'{kbps}k', '-bufsize', f'{kbps * 2}k', '-threads', '1', '-pix_fmt', 'yuv420p', '-g', str(fps * 2), '-c:a', 'copy', *(['-t', str(secs)] if secs else []), '-f', 'mpegts', '-'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    way = Out(out, kbps * 125 + 16000)
    def collect():
        while True:
            b = pack.stdout.read1(65536); way.give(b)
            if not b: return
    A = threading.Thread(target=collect, daemon=True); A.start(); n = late = bad = 0; f = None; threading.Thread(target=Whole.watch, daemon=True).start(); begun = tell = time.time(); cpu = time.process_time(); note = os.environ.get('NOTE')
    while not secs or n < secs * fps:
        t = base + n / fps; lead = t - time.time()
        if lead > AHEAD: time.sleep(min(.5, lead - AHEAD)); continue
        if pack.poll() is not None: raise SystemExit('the packer stopped')
        if lead < -30: raise SystemExit('much too slow')  # the computer slept or has far too much to do: begin anew
        if lead < 2 and f is not None and n % 3: late += 1  # too slow: the last picture once more
        else:
            try: g = P.picture(t); f = g.tobytes(); bad = 0
            except Exception:
                bad += 1
                if bad == 1: traceback.print_exc()
                if f is None or bad > fps * 3: raise
        pack.stdin.write(f); n += 1
        if time.time() - tell > 60:
            j = {'at': int(time.time()), 'since': int(begun), 'version': os.environ.get('VERSION', ''), 'ahead': round(lead, 1), 'twice': late, 'drawing': round((time.process_time() - cpu) / (time.time() - tell), 2), 'memory': int(open('/proc/self/statm').read().split()[1]) // 256, 'waits': way.waits() >> 10, 'breaks': way.breaks, 'scene': type(P.parts[P.current()][2]).__name__, 'scenes': len(P.parts), 'load': round(os.getloadavg()[0], 2)}; tell = time.time(); cpu = time.process_time(); j.update(whole=Whole.now, most=Whole.most, past=run.past()); print(json.dumps(j), file=sys.stderr, flush=True)
            if note:
                for name, b in (('stream.json', json.dumps(j).encode()), ('stream.jpg', cv2.imencode('.jpg', g, [1, 70])[1].tobytes())):
                    with open(f'{note}/{name}.new', 'wb') as h: h.write(b)
                    os.replace(f'{note}/{name}.new', f'{note}/{name}')
    P.stop = True; pack.stdin.close(); A.join(); way.t.join()
if __name__ == '__main__': main(sys.argv[1], *map(int, sys.argv[2:7]))

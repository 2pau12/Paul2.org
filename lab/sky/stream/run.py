#!/usr/bin/env python3
"""Keeps the live stream running (systemd: paul2-stream, see setup.sh in p2server.tgz). on.json says whether it runs and where to:
  on       false: nothing runs
  youtube  false: only a test, the pictures go nowhere; how it does stands in /live/stream.json, the last picture in /live/stream.jpg
Both, and every other file here, can be changed in the repository: the stream begins anew with them a few minutes later.
The key of the stream lies locked in data/locked.json (tools/lock.py youtube), the one for the chat too (tools/lock.py ytchat)."""
import base64, hashlib, json, os, re, shutil, signal, subprocess, sys, time
D = os.environ.get('P2SKY_DIR', '/opt/paul2/sky'); HERE = D + '/site/stream'; TO = os.environ.get('STREAM_BASE', 'rtmps://a.rtmps.youtube.com:443/live2/')
BESIDE = os.environ.get('STREAM_BESIDE', '/sys/fs/cgroup/system.slice/')  # where the kernel keeps count of the other services
def files():
    try: return {f: hashlib.sha256(open(f'{HERE}/{f}', 'rb').read()).hexdigest() for f in sorted(os.listdir(HERE)) if f.endswith(('.py', '.json'))}
    except OSError: return {}
def key(name):
    try:
        b = json.load(open(D + '/site/data/locked.json')).get(name)
        return subprocess.run(['openssl', 'pkeyutl', '-decrypt', '-inkey', D + '/lock.pem', '-pkeyopt', 'rsa_padding_mode:oaep', '-pkeyopt', 'rsa_oaep_md:sha256'], input=base64.b64decode(b), capture_output=True, check=True).stdout.decode().strip() if b else ''
    except Exception as e: print('key', name, type(e).__name__, flush=True); return ''
def locks():
    try: j = json.load(open(D + '/site/data/locked.json')); return [j.get(n) for n in ('youtube', 'ytchat')]
    except (OSError, ValueError): return None
def stop(p):
    if p and p.poll() is None:
        os.killpg(p.pid, signal.SIGTERM)
        try: p.wait(10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); p.wait()
    elif p:
        try: os.killpg(p.pid, signal.SIGKILL)  # its ffmpegs
        except OSError: pass
SLOW = 7; REST = 600  # how it ends when it can't keep up; how long it then leaves the computer to the website
def waits():  # how long the programs of the website had to wait for the processor: per cent of the last five minutes, None when the computer doesn't count it
    L = []
    for n in ('paul2-sky', 'caddy', 'nginx'):
        try: L.append(float(re.search(r'avg300=([\d.]+)', open(BESIDE + n + '.service/cpu.pressure').read())[1]))
        except (OSError, TypeError): pass
    return max(L) if L else None
def busy():  # the website goes first, always
    w = waits()
    if w is not None and w > 25: return f'the website is busy (waited {w:.0f} %)'
    try: free = int(re.search(r'MemAvailable:\s+(\d+)', open('/proc/meminfo').read())[1]) >> 10
    except (OSError, TypeError): return ''
    return f'little memory left ({free} MB)' if free < 120 else ''
OWN = os.environ.get('STREAM_OWN', '/tmp/oradaro_site')
def own():  # the stream runs from its own copy: the site keeps only its last two versions, and the letters and pictures of an older one would be gone while it still draws
    real = os.path.realpath(D + '/site'); shutil.rmtree(OWN, ignore_errors=True)
    for d in ('stream', 'art', 'data'): shutil.copytree(f'{real}/{d}', f'{OWN}/{d}')
LOG = '/tmp/oradaro_stream.log'  # /tmp is the service's own
def cgroup(name):  # what the service itself uses, with its ffmpegs
    try: return open('/sys/fs/cgroup' + open('/proc/self/cgroup').read().strip().rsplit(':', 1)[-1] + '/' + name).read()
    except OSError: return ''
def past(why=None):  # the last ten beginnings and why the one before ended: a new beginning would otherwise wipe that out
    p = D + '/live/stream-past.json'
    try: L = json.load(open(p))
    except (OSError, ValueError): L = []
    if why:
        try: j = json.load(open(D + '/live/stream.json'))
        except (OSError, ValueError): j = {}
        L = (L + [[int(time.time()), why, {k: j[k] for k in ('at', 'since', 'memory', 'most', 'load', 'ahead', 'twice') if k in j}, ' '.join(l.strip() for l in cgroup('memory.events').splitlines() if 'oom' in l)]])[-10:]
        try:
            with open(p + '.new', 'w') as f: json.dump(L, f)
            os.replace(p + '.new', p)
        except OSError as e: print('past', e, flush=True)
    return L
def last():  # the last line it said that isn't one of its regular reports
    try:
        with open(LOG, 'rb') as f: f.seek(max(0, os.path.getsize(LOG) - 4000)); L = [l for l in f.read().decode('utf8', 'replace').splitlines() if l.strip() and l[0] != '{']; return ' / '.join(([l for l in L if l[0] != '['] or L)[-2:])[:300]
    except OSError: return ''
def tell(code):  # nobody can look into the server from outside: so the reason stands where stream.json stands
    try:
        with open(LOG, 'rb') as f: f.seek(max(0, os.path.getsize(LOG) - 1500)); said = f.read().decode('utf8', 'replace')
        print(said, flush=True)
        with open(D + '/live/stream.json.new', 'w') as f: json.dump({'at': int(time.time()), 'stopped': code, 'said': said}, f)
        os.replace(D + '/live/stream.json.new', D + '/live/stream.json')
    except OSError as e: print('tell', e, flush=True)
def main():
    p, was, wait, since, me = None, None, 5, 0, files().get('run.py'); signal.signal(signal.SIGTERM, lambda *a: (stop(p), past('told to stop'), sys.exit(0)))
    past('the service began')
    while True:
        now = files()
        if not now: time.sleep(20); continue  # the site is being changed
        if now.get('run.py') != me: past('a new run.py'); stop(p); return  # a new version of this program: systemd starts it
        now = now, locks()
        try: c = json.load(open(HERE + '/on.json'))
        except (OSError, ValueError): time.sleep(5); continue  # changed just now
        if p and p.poll() is not None: code = p.returncode; print('stopped, code', p.returncode, flush=True); past(f'stopped, code {p.returncode}: ' + last()); tell(p.returncode); stop(p); p = None; wait = 5 if time.time() - since > 600 else min(300, wait * 2); time.sleep(wait if code != SLOW else REST)
        if p and now != was:
            time.sleep(5)  # only when it is still so a moment later: the site is swapped file by file
            if (files(), locks()) != now: continue
            print('something new is here', flush=True); past('new files' if now[0] != was[0] else 'new keys'); stop(p); p = None
        if p and (b := busy()): print(b, flush=True); past('gave way: ' + b); stop(p); p = None; time.sleep(REST); continue
        if not p and c.get('on') and not busy():
            k = key('youtube') if c.get('youtube') else ''
            if c.get('youtube') and not k: print('no key', flush=True); time.sleep(60); continue
            try: own()
            except (OSError, shutil.Error) as x: print('copy', x, flush=True); time.sleep(20); continue
            e = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'HOME': '/tmp', 'LANG': 'C.UTF-8', 'NOTE': D + '/live', 'GROUND': os.environ.get('GROUND', '/opt/paul2/stream/ground/g2'), 'REAL': '1', 'VERSION': hashlib.sha256(json.dumps(now[0]).encode()).hexdigest()[:8], 'STREAM_TO': TO + k if k else '/dev/null', 'YT_KEY': key('ytchat') if k else '', 'YT_CHANNEL': c.get('channel', ''), 'PYTHONDONTWRITEBYTECODE': '1', 'OPENBLAS_NUM_THREADS': '1', 'MALLOC_ARENA_MAX': '2', 'OMP_NUM_THREADS': '1'}
            if os.environ.get('SSL_CERT_FILE'): e.update({q: os.environ[q] for q in os.environ if 'proxy' in q.lower() or q == 'SSL_CERT_FILE'})
            p = subprocess.Popen([sys.executable, OWN + '/stream/live.py', 'KEY', *map(str, c['size']), str(c['fps']), str(c['kbps'])], env=e, start_new_session=True, stderr=open(LOG, 'wb')); was = now; since = time.time(); print('the stream begins,', 'to YouTube' if k else 'as a test', flush=True)
        time.sleep(20)
if __name__ == '__main__': main()

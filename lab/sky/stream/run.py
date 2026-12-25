#!/usr/bin/env python3
"""Keeps the live stream running (systemd: paul2-stream, see setup.sh in p2server.tgz). on.json says whether it runs and where to:
  on       false: nothing runs
  youtube  false: only a test, the pictures go nowhere; how it does stands in /live/stream.json, the last picture in /live/stream.jpg
Both, and every other file here, can be changed in the repository: the stream begins anew with them a few minutes later.
The key of the stream lies locked in data/locked.json (tools/lock.py youtube), the one for the chat too (tools/lock.py ytchat)."""
import base64, hashlib, json, os, signal, subprocess, sys, time
D = os.environ.get('P2SKY_DIR', '/opt/paul2/sky'); HERE = D + '/site/stream'; TO = os.environ.get('STREAM_BASE', 'rtmps://a.rtmps.youtube.com:443/live2/')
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
LOG = '/tmp/oradaro_stream.log'  # /tmp is the service's own
def tell(code):  # nobody can look into the server from outside: so the reason stands where stream.json stands
    try:
        with open(LOG, 'rb') as f: f.seek(max(0, os.path.getsize(LOG) - 1500)); said = f.read().decode('utf8', 'replace')
        print(said, flush=True)
        with open(D + '/live/stream.json.new', 'w') as f: json.dump({'at': int(time.time()), 'stopped': code, 'said': said}, f)
        os.replace(D + '/live/stream.json.new', D + '/live/stream.json')
    except OSError as e: print('tell', e, flush=True)
def main():
    p, was, wait, since, me = None, None, 5, 0, files().get('run.py'); signal.signal(signal.SIGTERM, lambda *a: (stop(p), sys.exit(0)))
    while True:
        now = files()
        if not now: time.sleep(20); continue  # the site is being changed
        if now.get('run.py') != me: stop(p); return  # a new version of this program: systemd starts it
        c = json.load(open(HERE + '/on.json')); now = now, locks()
        if p and p.poll() is not None: print('stopped, code', p.returncode, flush=True); tell(p.returncode); stop(p); p = None; wait = 5 if time.time() - since > 600 else min(300, wait * 2); time.sleep(wait)
        if p and now != was: print('something new is here', flush=True); stop(p); p = None
        if not p and c.get('on'):
            k = key('youtube') if c.get('youtube') else ''
            if c.get('youtube') and not k: print('no key', flush=True); time.sleep(60); continue
            e = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'HOME': '/tmp', 'LANG': 'C.UTF-8', 'NOTE': D + '/live', 'GROUND': os.environ.get('GROUND', '/opt/paul2/stream/ground/g2'), 'REAL': '1', 'VERSION': hashlib.sha256(json.dumps(now[0]).encode()).hexdigest()[:8], 'STREAM_TO': TO + k if k else '/dev/null', 'YT_KEY': key('ytchat') if k else '', 'YT_CHANNEL': c.get('channel', ''), 'PYTHONDONTWRITEBYTECODE': '1', 'OPENBLAS_NUM_THREADS': '1', 'MALLOC_ARENA_MAX': '2', 'OMP_NUM_THREADS': '1'}
            if os.environ.get('SSL_CERT_FILE'): e.update({q: os.environ[q] for q in os.environ if 'proxy' in q.lower() or q == 'SSL_CERT_FILE'})
            p = subprocess.Popen([sys.executable, HERE + '/live.py', 'KEY', *map(str, c['size']), str(c['fps']), str(c['kbps'])], env=e, start_new_session=True, stderr=open(LOG, 'wb')); was = now; since = time.time(); print('the stream begins,', 'to YouTube' if k else 'as a test', flush=True)
        time.sleep(20)
if __name__ == '__main__': main()

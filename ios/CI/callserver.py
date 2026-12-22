"""A Nefima server on this Mac for the call test: the real PocketBase with our own hooks, and two invented friends.
callserver.py <folder> <pocketbase>: keeps running; puts their logins (mila.json, paul.json) and the page (live.html) in the folder."""
import json, os, secrets, shutil, signal, subprocess, sys, tarfile, time, urllib.request

out, pb = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
repo = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
home = out + "/server/pb"
shutil.rmtree(out + "/server", ignore_errors=True)
os.makedirs(home)
with tarfile.open(repo + "/p2server.tgz") as t:
    for m in t.getmembers():
        if m.name.startswith(("pb_hooks/", "pb_migrations/")) and m.isfile():
            t.extract(m, home, filter="data")
for k in ("p2_backup.key", "thaleon.key"):
    open(home + "/" + k, "w").write(secrets.token_hex(32))
where = ["--dir=" + home + "/pb_data", "--hooksDir=" + home + "/pb_hooks", "--migrationsDir=" + home + "/pb_migrations"]
log = open(out + "/server/pb.log", "w")
subprocess.run([pb, "superuser", "upsert", "root@example.com", "rootrootroot", *where], cwd=home, stdout=log, stderr=log, check=True)
server = subprocess.Popen([pb, "serve", "--http=127.0.0.1:8090", "--hooksWatch=false", *where], cwd=home, stdout=log, stderr=log)
signal.signal(signal.SIGTERM, lambda *_: (server.terminate(), sys.exit()))


def call(path, body=None, token=None, method=None):
    r = urllib.request.Request("http://127.0.0.1:8090/api/" + path, json.dumps(body).encode() if body is not None else None,
                               {"content-type": "application/json", **({"authorization": token} if token else {})}, method=method)
    return json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r, timeout=15))


for i in range(150):
    try:
        call("health")
        break
    except OSError:
        time.sleep(0.2)
root = call("collections/_superusers/auth-with-password", {"identity": "root@example.com", "password": "rootrootroot"})["token"]
people = {}
for user, name in (("mila", "Mila Jansen"), ("paul", "Paul")):
    word = secrets.token_hex(12)
    people[user] = call("collections/users/records", {"email": user + "@example.com", "password": word, "passwordConfirm": word, "username": user + "_test", "name": name, "verified": True}, root)["id"]
    login = call("collections/users/auth-with-password", {"identity": user + "@example.com", "password": word})
    json.dump({"token": login["token"], "record": login["record"]}, open(f"{out}/{user}.json", "w"))
for a, b in (("mila", "paul"), ("paul", "mila")):
    call("collections/follows/records", {"follower": people[a], "following": people[b]}, root)
page = out + "/live.html"
subprocess.run([sys.executable, repo + "/messenger-src/build.py", page], check=True, stdout=subprocess.DEVNULL)
text = open(page, encoding="utf8").read()
stats = r"STATS={on:/(^|\.)nefima\.com$/.test(location.hostname)"
assert stats in text        # test runs are not visitors
text = text.replace(stats, "STATS={on:false").replace("<head>", "<head><script>window.P2_API='https://localhost:8443';" +
    "localStorage.setItem('p2m-alertask','1');" + "".join(f"localStorage.setItem('p2m-bknudge-{i}','1');" for i in people.values()) +
    "</script>", 1)      # no questions about notifications or a PIN in between
open(page, "w", encoding="utf8").write(text)
print("server ready", flush=True)
server.wait()

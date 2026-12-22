"""Real calls between the app on a simulator and the website in Chrome, over a Nefima server on this Mac: the website calls,
the app picks up, both hear each other, the app turns on its camera, the website hangs up; then the app makes a video call.
And a reply from a notification, which the app locks itself: the website has to be able to read it.
calls.py "iPhone 17 Pro". Pictures end up with the others, see pictures.py."""
import json, os, pathlib, platform, shutil, subprocess, sys, time, urllib.request, zipfile
from simulator import WORK, Simulator, say, until

here = pathlib.Path(__file__).resolve().parent
home = WORK / "call"
shutil.rmtree(home, ignore_errors=True)
home.mkdir(parents=True)

# the same server program as the real one (setup.sh in p2server.tgz), for this Mac
version = "0.40.6"
kind = "arm64" if platform.machine() == "arm64" else "amd64"
urllib.request.urlretrieve(f"https://github.com/pocketbase/pocketbase/releases/download/v{version}/pocketbase_{version}_darwin_{kind}.zip", home / "server.zip")
with zipfile.ZipFile(home / "server.zip") as z:
    z.extract("pocketbase", home)
(home / "pocketbase").chmod(0o755)
subprocess.run(["npm", "install", "--prefix", home, "--no-audit", "--no-fund", "playwright-core@1.63.0"], check=True, stdout=subprocess.DEVNULL)

# the page in the app only talks to https: a certificate for this Mac alone, which the simulator is told to trust
(home / "tls.cnf").write_text("""[req]
distinguished_name=n
[n]
[ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
[site]
subjectAltName=DNS:localhost
extendedKeyUsage=serverAuth
""")
for line in ("req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -days 30 -subj /CN=NefimaCallTest -config tls.cnf -extensions ca",
             "req -newkey rsa:2048 -nodes -keyout tls.key -out tls.csr -subj /CN=localhost -config tls.cnf",
             "x509 -req -in tls.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 30 -extfile tls.cnf -extensions site -out tls.pem"):
    subprocess.run(["openssl", *line.split()], cwd=home, check=True, stderr=subprocess.DEVNULL)

s = Simulator(sys.argv[1])
s.install()
s.ctl("keychain", s.id, "add-root-cert", str(home / "ca.pem"))
helpers = []


def helper(name, *command, **env):
    log = home / (name + ".log")
    helpers.append(subprocess.Popen(command, stdout=log.open("w"), stderr=subprocess.STDOUT, env={**os.environ, **env}))
    until(lambda: name + " ready" in log.read_text(), "the " + name + " starts", 120)
    say(name, "ready")


def website():
    try:
        return json.loads((home / "seen.json").read_text())
    except (OSError, ValueError):
        return {}


def website_does(what):
    (home / "do").write_text(what)


def expect(what, true, patience=60, must=True):
    def now():
        try:
            return true(website(), s.state)
        except KeyError:        # that side hasn't said anything yet
            return False
    done = until(now, what, patience, must=False)
    say("OK: " if done else "NOT:", what, "| website", website(), "| app", s.state)
    if must and not done:
        raise SystemExit("didn't happen: " + what)


try:
    helper("server", sys.executable, here / "callserver.py", home, home / "pocketbase")
    helper("browser", "node", here / "browser.cjs", home, NODE_PATH=str(home / "node_modules"))
    mila = json.loads((home / "mila.json").read_text())["record"]["id"]
    s.start(NEFIMA_API="https://localhost:8443", NEFIMA_PAGE=home / "live.html", NEFIMA_LOGIN=home / "paul.json", NEFIMA_GO="#/u/" + mila)
    expect("the chat with Mila is open in the app", lambda web, app: app.get("page") == "#/u/" + mila, 120)
    time.sleep(3)

    website_does("call")
    expect("the website calls, the app rings", lambda web, app: app["phase"] == "incoming")
    s.picture("real-1-rings", 2)
    s.do("answer")
    expect("the app picks up, they are connected", lambda web, app: web["state"] == "connected" and app["phase"] == "talking")
    expect("the app hears the website", lambda web, app: app.get("audio in", 0) > 4000)
    # not every Mac here has a microphone
    expect("the website hears the app", lambda web, app: web["audio"] > 4000, 20, must=False)
    s.picture("real-2-talking", 2)
    s.do("camera")
    expect("the website sees the app's camera", lambda web, app: web["frames"] > 10)
    s.picture("real-3-camera", 2)
    website_does("hangup")
    expect("the website hangs up, the app too", lambda web, app: app["phase"] == "none")

    s.do("""js document.querySelector('button[aria-label="Video call"]').click()""")
    expect("the app makes a video call, the website rings", lambda web, app: web["rings"] and app["phase"] == "outgoing")
    s.picture("real-4-calling", 2)
    website_does("answer")
    expect("they see each other", lambda web, app: web["frames"] > 10 and app.get("frames", 0) > 10)
    s.picture("real-5-video", 2)
    s.do("hangup")
    expect("the app hangs up, the website too", lambda web, app: not web["incall"] and app["phase"] == "none")

    s.do("reply u:" + mila + " Typed under a notification")
    expect("the website can read a reply from a notification", lambda web, app: "Typed under a notification" in web["chat"])
except BaseException:
    s.picture("real-lost", 2)
    for name in ("browser.log", "server.log", "server/pb.log"):
        lines = (home / name).read_text().splitlines() if (home / name).exists() else ["nothing"]
        crash = next((n for n, line in enumerate(lines) if line.startswith(("panic", "fatal error", "SIG"))), None)
        print("---", name)
        print("\n".join(lines[-40:] if crash is None else lines[max(0, crash - 5):crash + 40]))
    print("--- the app")
    print("\n".join(s.ctl("spawn", s.id, "log", "show", "--last", "5m", "--style", "compact", "--predicate", 'process == "Nefima" AND eventMessage CONTAINS "Nefima"').splitlines()[-40:]))
    raise
finally:
    for h in helpers:
        h.terminate()

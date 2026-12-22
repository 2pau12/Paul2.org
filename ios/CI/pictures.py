"""Pictures of Nefima on a simulator, in $RUNNER_TEMP/nefima/pictures: its pages (with the invented people of
messenger-src/mock.js) and the call screens. pictures.py "iPhone 17 Pro" """
import pathlib, shutil, subprocess, sys, time
from simulator import Simulator, say, until

here = pathlib.Path(__file__).resolve().parent
s = Simulator(sys.argv[1])
s.install()
files = s.folder
subprocess.run([sys.executable, here / "testpage.py", files / "page.html"], check=True)
text = (files / "page.html").read_text()
(files / "login.html").write_text(text.replace("/?as=paul2", "/?as=nobody"))
for f in (here.parent / "Pictures").glob("*.jpg"):
    shutil.copy(f, files)
nowhere = {"NEFIMA_API": "http://127.0.0.1:9"}      # never the real server


def show(page, name, wait=1.5):
    s.do("go #/" + page)
    until(lambda: s.state.get("page", "").startswith("#/" + page.split("/")[0]), page)
    time.sleep(wait)
    s.picture(name)


try:
    s.start(NEFIMA_PAGE=files / "login.html", **nowhere)
    until(lambda: s.state.get("page"), "the login page", 300)     # the very first start takes long
    time.sleep(2)
    s.picture("login")
    s.start(NEFIMA_PAGE=files / "page.html", NEFIMA_GO="#/chats", **nowhere)
    until(lambda: s.state.get("page"), "the chats", 120)
    time.sleep(3)
    s.picture("chats")
    for page, name in (("u/u_mila", "chat"), ("news", "news"), ("settings/notifications", "settings"), ("a/ai", "thaleon"), ("contacts", "contacts")):
        show(page, name)
    if "iPad" in s.name:
        s.do("side")
        time.sleep(3)
        show("u/u_mila", "chat-side")

    look = {"NEFIMA_FACES": f"{files}/face0.jpg,{files}/face1.jpg", "NEFIMA_CAMERAS": f"{files}/camera0.jpg,{files}/camera1.jpg", "NEFIMA_PAGE": files / "page.html",
            "NEFIMA_GO": "#/u/u_mila", **nowhere}
    kinds = ["incoming", "voice", "video", "group", "groupvideo", "video+small", "incomingvideo", "outgoing", "voice+small"]
    for kind in kinds[:6] if "Duo" in s.name else kinds:        # the Macs that know the iPhone Duo are slow
        s.start(NEFIMA_DEMO=kind, **look)
        until(lambda: s.state.get("page") and s.state.get("phase", "none") != "none", kind, 120)
        time.sleep(3 if "video" in kind or "small" in kind else 1.5)
        s.picture("call-" + kind.replace("+", "-"))
        if kind == "video" and "iPad" in s.name:
            s.do("side")
            time.sleep(3)
            s.picture("call-video-side")
            s.do("up")
    say("all there")
except BaseException:
    s.lost()
    raise

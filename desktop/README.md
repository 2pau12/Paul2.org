# Paul2 for Windows (with Thaleon anywhere on the PC)

Paul2 in its own window that hides to the tray, plus what a web page can't do. Switched on in
Settings > Thaleon > "Thaleon anywhere on this PC" (off until you turn it on):

- A shortcut (Alt+Space by default; Ctrl+Alt+Space, Ctrl+Shift+Space, Alt+T, Ctrl+Alt+T or the Copilot key) or
  "Hey Thaleon" drops a bar down at the top of the screen, over any app. Talk, or type in it.
- Thaleon writes into the box that had the cursor ("write an excuse for my teacher, I'm sick, in Dutch"): Ctrl+V into
  that window, and the text stays on the clipboard. Never into a password box. You send it yourself.
- Paul2 messages ("send dad on Paul2 that I love him"), Spotify's search ("play Drake"), media keys ("next song",
  "volume up", "pause"), apps and websites ("open notepad", "open youtube"), chess against Thaleon, and everything
  Hey Thaleon does in the app.
- YouTube in Paul2's own YouTube window (`yt.js`, its own sign-in): "show me a random video on my For You",
  "something different", "search for cats and show me the 2nd video", "the 3rd one", "full screen", "skip 30
  seconds", "pause the video". Thaleon numbers the videos it sees (blue badges); ads and Shorts aren't numbered.
  Nothing is done on the YouTube account (no likes, subscriptions, comments), no ad blocking, no downloads.
- Websites open in the browser chosen in Settings (Opera GX, Chrome, Edge, Firefox, Brave, Opera, Vivaldi, or
  Windows' default); "search for …" uses the chosen search engine; "search Netflix/Amazon/Reddit/… for …";
  "look up … on Wikipedia" (read out, article opened); "research …" (Wikipedia + Paul2 News, written up by the
  model on this PC, saved with sources in the Thaleon chat).
- The morning briefing ("good morning", "briefing"): plan, weather, who wrote, top news; offered in the bar the
  first time the PC is unlocked before noon.
- Only on the @paul2 account (`pc.js`): "I'll be away for two weeks" (asks first; the PC stays awake while Paul2
  runs, sleep and hibernate timeouts 0, Windows updates paused through one Windows permission prompt, Ollama and
  Paul2 start with Windows, Ollama restarted if it stops answering; "I'm back" undoes it), "open PowerShell",
  "connect to the server", "run p2update" (asks first; `ssh -t <server> "bash -ic p2update"` in a visible window;
  the server is set in Settings).
- Screen control (`pc.js`, needs a vision model in Ollama, `qwen3-vl:8b`; Settings can download it): "take over:
  …", "click …", "open Claude and go to project … and say …". Screenshot, the model picks one action, the helper
  clicks or types, repeat (at most 25 steps / 5 minutes). A blue frame shows while it works; Esc or moving the
  mouse stops it; it asks before sending, posting, deleting or buying, and never types into password boxes.
- Not built on purpose: moves on chess.com and answers in Kahoot and other quizzes (cheating there), also not
  through screen control. Spotify only gets its search opened (Spotify's terms forbid voice/AI control).

Files: `main.js` (window, tray, shortcut, bar, what the page may ask for), `bar.html` (the drop-down),
`win.js` + `helper.ps1` (one PowerShell started once: the window in front, the box with the cursor through UI
Automation, Ctrl+V, media keys), `preload-app.js` (gives `window.p2desk` to paul2.org only),
`yt.js` (the YouTube window), `pc.js` (browsers, away mode, PowerShell, screen control), `installer.nsi`.
The thinking is in the web app: `messenger-src/src/desk.js`, `desk-yt.js`, `desk-pc.js`, `brief.js` and
`chess-thaleon.js`.

If Ollama runs on the PC (it does on Paul2's), writing goes straight to it on 127.0.0.1:11434; otherwise to
Thaleon on the server.

## Build

- Windows: `npm install`, then `npm run dist` (electron-builder's own installer) -> `dist/Paul2-Setup.exe`.
- Linux: `sh build-win.sh` (needs wine for the exe's icon; the installer is made with NSIS from `installer.nsi`).
- Try it without Windows: `P2_URL='http://localhost:8765/index.html?as=paul2' npx electron --no-sandbox .` with
  the mock build of the web app served on that port; `P2_SELFTEST=/path/to/script.js` runs a script that gets
  `{app, cfg, hotkey, toApp, appWin, bar, ...}` (fake microphone on). The Windows helper can't run there.

Where people get it: `download/Paul2-Setup.exe` in the site (https://paul2.org/download/Paul2-Setup.exe), linked from
Settings > Thaleon in a browser on Windows. A new version: copy the new installer over that file. GitHub refuses files over
100 MB, so keep it under that.

The installer isn't code-signed, so Windows SmartScreen says "Windows protected your PC" the first time:
More info, then Run anyway. A code-signing certificate removes that.

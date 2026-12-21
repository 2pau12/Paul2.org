# Paul2 for Windows (Thaleon anywhere on the PC)

A small helper that lives in the tray (hidden icons) and does what a web page can't. It has no window of its own:
the app is paul2.org in your browser, and the helper's settings are in Settings > Thaleon there ("Thaleon on this
PC", off until you turn it on), saved with your account, so you change them on the website or on your phone and
the helper picks them up within a minute. The tray icon's menu has the same switch for the wake word, "Open
Paul2", YouTube and "Thaleon settings".

- A shortcut (Alt+Space by default; Ctrl+Alt+Space, Ctrl+Shift+Space, Alt+T, Ctrl+Alt+T or the Copilot key) or
  "BingBing" / "Hey Thaleon" drops a bar down at the top of the screen, over any app. Talk, or type in it. Follow-ups
  ("the second one", "full screen", "close it") work without saying the wake word again while the bar is open.
- Thaleon writes into the box that had the cursor ("write an excuse for my teacher, I'm sick, in Dutch"): Ctrl+V into
  that window, and the text stays on the clipboard. Never into a password box. You send it yourself.
- YouTube in YOUR browser: "open youtube" just opens it (nothing is said), "search for cats on youtube" shows the
  results, "show me the second video" opens that one in the same tab, then "full screen", "pause", "skip 30
  seconds", "next video", "close it". A hidden finder (`yt.js`, its own sign-in, auto "Reject all" on the cookie
  page) only collects the video links so Thaleon knows which one is "the 2nd"; the video itself plays in your
  browser. Nothing is done on the YouTube account, no ad blocking, no downloads.
- Windows by voice (`helper.ps1` Win/List): "full screen" (the video, the browser with F11, else maximise), "close
  it", "put it on the left / right / top / bottom / bottom left / in the middle", "smaller", "bigger", "other
  screen", "minimise", "show the desktop", "switch to Spotify", "bring up Discord", "next tab", "close the tab",
  "new tab", "scroll down". "it" is the window in front, or name one ("close Spotify").
- Games: "open Fortnite" starts it through the Epic Games Launcher (read from Epic's manifests; Steam games from
  the Steam library), "close Fortnite" quits it, "exit Fortnite" only switches away (minimises).
- Volume: "10% louder", "a bit quieter", "set the volume to 40", "mute" (Core Audio, not key presses).
- WhatsApp (the WhatsApp app or web.whatsapp.com in the browser): "send Mila on WhatsApp that I'm late" (asks
  "Send ... to Mila?" first), "call Mila on WhatsApp" (opens the chat; presses the call button only with screen
  control on, otherwise says where it is), "open the chat with Mila".
- Paul2 messages ("send dad on Paul2 that I love him"), Spotify's search ("play Drake"), media keys ("next song",
  "pause"), apps and websites ("open notepad", "open netflix"), chess against Thaleon, and everything BingBing does
  in the app.
- Websites open in the browser chosen in Settings (Opera GX, Chrome, Edge, Firefox, Brave, Opera, Vivaldi, or
  Windows' default); "search for ..." uses the chosen search engine; "search Netflix/Amazon/Reddit/... for ...";
  "look up ... on Wikipedia" (read out, article opened); "research ..." (Wikipedia + Paul2 News, written up by the
  model on this PC, saved with sources in the Thaleon chat).
- The morning summary ("good morning", "give me my morning summary", "briefing"): today's lessons as subjects with
  when school starts and ends (Smartschool), otherwise the plan, to-dos, the top news, weather, who wrote; said in
  plain words and shown as a card in the drop-down (`brief.js`). Offered in the bar the first time the PC is
  unlocked before noon.
- Only on the @paul2 account (`pc.js`): "I'll be away for two weeks" (asks first; the PC stays awake while Paul2
  runs, sleep and hibernate timeouts 0, Windows updates paused through one Windows permission prompt, Ollama and
  Paul2 start with Windows, Ollama restarted if it stops answering; "I'm back" undoes it), "open PowerShell",
  "connect to the server", "run p2update" (asks first; `ssh -t <server> "bash -ic p2update"` in a visible window;
  the server is set in Settings).
- Screen control (`pc.js`, needs a vision model in Ollama, `qwen3-vl:8b`; Settings can download it): "take over:
  ...", "click ...", "open Claude and go to project ... and say ...". Screenshot, the model picks one action, the
  helper clicks or types, repeat (at most 25 steps / 5 minutes). A blue frame shows while it works; Esc or moving
  the mouse stops it; it asks before sending, posting, deleting or buying, and never types into password boxes.
- Not built on purpose: moves on chess.com and answers in Kahoot and other quizzes (cheating there), also not
  through screen control. Spotify only gets its search opened (Spotify's terms forbid voice/AI control).

Files: `main.js` (tray, shortcut, bar, windows, games, YouTube, WhatsApp, volume, what the page may ask for),
`bar.html` (the drop-down and the briefing card), `win.js` + `helper.ps1` (one PowerShell started once: the window
in front, the box with the cursor through UI Automation, Ctrl+V, key presses, window moves, the list of windows,
the volume), `preload-app.js` (gives `window.p2desk` to paul2.org only), `yt.js` (the hidden YouTube finder),
`pc.js` (browsers, games, away mode, PowerShell, screen control), `installer.nsi`.
The thinking is in the web app: `messenger-src/src/desk.js` (settings, sync, volume, writing), `desk-yt.js`,
`desk-win.js` (windows, tabs, games, WhatsApp), `desk-pc.js`, `brief.js` and `chess-thaleon.js`, each with its
words in the 6 languages.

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

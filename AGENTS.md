# AGENTS.md: handoff guide for AI coding assistants (Codex, ChatGPT, Claude)

Read this whole file before changing anything. It explains what paul2.org is, how the code and
server fit together, the traps we already fell into, and how the owner (Paul2) wants to work.

## 1. What paul2.org is

paul2.org is **Paul2 Messenger**: a private messaging web app (installable PWA) in the style of
WhatsApp / Signal. It used to be a games and learning site; since 2026-12-10 it is messaging only.

- Frontend: one static `index.html` (plain JavaScript, no framework) served by **GitHub Pages**
  from this repo (`CNAME` = paul2.org). Merging into `main` = live within about a minute.
- Backend: **PocketBase 0.40.6** at **https://api.paul2.org** on Paul2's own Hetzner server.
- Main features: 1:1 and group chats, end-to-end encryption (text, photos, videos, stories, group
  names), voice/video calls (WebRTC) with screen sharing and a pop-out window, push alerts,
  stories (24 h), read ticks, typing dots, reminders ("Remind me later"), GIF search (KLIPY),
  link previews, group invite links, friend invite links with an Ambassador badge, PIN chat backup,
  an official "Paul2" broadcast chat, reports and moderation, the **Kovi** quick-answers assistant
  with in-app directions, dictation, and 6 languages.

## 2. Repo layout

```
index.html            BUILT FILE. Never edit by hand. Made by messenger-src/build.py
messenger-src/
  build.py            joins src/*.js + style.css + translations into ../index.html
  i18n.py             run after changing translations
  i18n/keys.json      English texts (numbered keys)
  i18n/{nl,fr,de,ro,it}.txt   one "number|translation" per line
  mock.js             fake server for local testing (see section 5)
  logo.svg
  src/                the app (see section 7 for which file does what)
p2server.tgz          THE ONLY COPY OF THE SERVER SOURCE (pb_hooks, pb_migrations, setup.sh,
                      ai/, imgcheck/). Extract, edit, repack with the same file list.
u                     the server update script (installs the `p2update` command)
sw.js                 service worker: push alerts, notification taps. Does not cache the app.
manifest.webmanifest, icon*.png, icon.svg, apple-touch-icon.png, favicon.ico   app icons
app-shots/            screenshots used by the install prompt (manifest)
vendor/               third-party libs: maplibre.js, tf.min.js + nsfw/ (on-device nudity
                      check), qr.js
```

Build order of the JS files is the `order` list in `build.py`. A new file in `src/` must be
added there. `build.py` also writes a build id into `<meta name="p2-build">`; open tabs compare
it and show an "update available" banner.

Languages: **en, nl, fr, de, ro, it** (Italian is required for every new text; Paul2's moderator
is Italian). List is `LANGS` in `src/prefs.js`. Server-side texts (emails, push) also exist in
6 languages: `pb_hooks/p2_mailtexts.js` and `PUSH_T` in `pb_hooks/p2_utils.js`.

## 3. Deploy

### Frontend
1. Edit `messenger-src/`, run `python3 messenger-src/i18n.py` (if texts changed) and
   `python3 messenger-src/build.py`.
2. Commit the source **and** the rebuilt `index.html` on a branch, open a PR.
3. **Wait until Paul2 writes "publish"** (or similar) before merging. Merge (squash) = live.

### Backend (only if p2server.tgz changed)
1. Merge the PR first (the server downloads `p2server.tgz` from paul2.org).
2. Paul2 then types `p2update` in the Hetzner web console (as root). It downloads
   `https://paul2.org/p2server.tgz?t=<time>` and runs `setup.sh`. It prints
   `PAUL2 UPDATE OK` or `PAUL2 UPDATE FAILED`.
3. **GitHub Pages caches files for up to 10 minutes.** The `?t=` trick usually beats it, but
   tell Paul2 to wait about 10 minutes after a merge before running `p2update`, and to run it
   again if a new feature is missing.
4. Client code must keep working with an older server: check `/api/p2/caps` (or catch a 404)
   and fall back, because Paul2 may run `p2update` hours later.

Always tell Paul2 clearly in your reply whether a change **needs p2update** or not.

## 4. The server

- Hetzner Cloud **CPX12, Helsinki**: 1 shared vCPU, 2 GB RAM + 2 GB swap, Ubuntu 24.04.
  DNS `api` A-record at GoDaddy. Paul2 uses the Hetzner web console (German UI; it types as a
  US keyboard while Paul2 has QWERTZ, so `-` is the `ß` key).
- `setup.sh` (inside p2server.tgz, safe to re-run) installs: PocketBase in `/opt/paul2/pb`
  (service `paul2-pb`, listens on 127.0.0.1:8090), **Caddy** for HTTPS, **coturn** (TURN relay
  for calls, port 3478), `paul2-imgcheck` (Python: NudeNet + web push sender), Kovi services
  (`paul2-ai` helper on 127.0.0.1:8097, `paul2-llm` llama.cpp on 8096, `paul2-stt` dictation),
  swap, ufw firewall, and `/usr/local/bin/p2update`.
- Settings come from `/root/paul2-settings.env` on the server (domain, admin login, optional
  P2AI_* settings). Secrets live only on the server, never in this repo.
- Health: `https://api.paul2.org/api/health`. Update/backend errors:
  `https://api.paul2.org/p2diag/log.txt`. Kovi status: `https://api.paul2.org/p2diag/ai.txt`.
- PocketBase dashboard: `https://api.paul2.org/_/` (Paul2 logs in; roles are ticked there).
- Custom routes are all under `/api/p2/...` in `pb_hooks/*.pb.js`. Live events use a realtime
  topic `p2` (helper `rtSend` in p2_utils).
- Email: **Resend** SMTP (smtp.resend.com:587), sender `no-reply@paul2.org`, set in the
  PocketBase dashboard by Paul2. Free tier = 100 mails/day. Used for verification, login codes
  (two-step), password reset, in the user's language (`p2_mail.pb.js`).
- **NEVER delete or regenerate `/opt/paul2/pb/p2_backup.key`.** It is the server secret for
  the PIN chat backups. Without it every user's backup becomes unopenable forever. Same care for
  `/opt/paul2/keys/` (TURN secret, push keys) and `pb_data/` (the database).

### PocketBase gotchas (all learned the hard way)
1. Top-level `const`/functions in a `.pb.js` file are **not visible** inside `routerAdd`,
   `cronAdd` or hook handlers. Use literals, or `require(`${__hooks}/p2_utils.js`)` inside the
   handler.
2. In rules, `members ?= @request.auth.id` **never matches** a multi-relation. Use
   `members.id ?= @request.auth.id`.
3. In migrations, `new Collection({fields:[...]})` loses fields. Create the collection, then
   `fields.add(...)` one by one (the existing `coll()` helper pattern). Quote `from`/`to` in
   index SQL.
4. New migrations need a **higher timestamp** than the newest one (currently 1766800000).
   Never edit an old migration that already ran on the live server; add a new one.
5. Default body limit is 32 MB; big uploads need `$apis.bodyLimit(...)` on the route.
6. Creating a user ignores protected fields like `mod`; set them with a superuser PATCH.
7. OAuth (Google) sign-ups need `createData.username` (and `createData.inviter` for invites).
8. Sensitive fields (e.g. `invited_by`, `invites`) are marked hidden so normal users can't read
   or filter them.

## 5. Test locally (no real server needed)

```
cd messenger-src && python3 i18n.py && python3 build.py
# make a TEST COPY of ../index.html with <script src="messenger-src/mock.js"></script>
# inserted right after <body>, then serve the repo root:
python3 -m http.server 8000
# open http://localhost:8000/test.html?as=paul2   and in a 2nd tab ?as=mila
```

- Every mock account: password `password`, email code `123456`. Mock users include paul2
  (admin), mila, noor, sam, jules, cla (moderator).
- Never commit the mock-injected copy. Real `index.html` must not load mock.js.
- Mock hooks: `P2_FAKE_AI`, `P2_FAKE_GIFS`, `P2_FAKE_SAFE(el)`, `P2_OLD_SERVER`,
  `P2_OLD_GROUPS`; localStorage `p2fake-nokey` = simulate a device without keys. Mock
  localStorage keys are prefixed `<as>:`.
- Playwright + Chromium is the usual way to click through and take screenshots (phone size
  ~390x844 and desktop ~1280x800, light and dark).
- Server changes: download PocketBase 0.40.6 from GitHub releases, extract p2server.tgz,
  `./pocketbase migrate up --migrationsDir=...` then `serve --hooksDir=... --migrationsDir=...`
  and call the routes with curl. The production server has never been reachable from an AI
  sandbox; Paul2 tests live.

## 6. Roles

- `users.mod` = full admin (Paul2's own @paul2 account). Blue check. Settings > Admin:
  broadcast to everyone (text/photo/video, official chat `#/o/paul2`), feedback inbox, GIF key,
  reports, bans.
- `users.reviewer` = limited moderator (@cla, Italian). **Yellow** check. Only reports (mark
  handled, ban/unban normal users). Can't broadcast or change roles. Server check:
  `requireReviewer` in p2_utils.
- Ambassador badge (violet two-people icon, `AMB()` in invite.js): earned after 2 confirmed
  invited friends. Not a check mark.
- Roles are ticked by Paul2 in the PocketBase dashboard.

## 7. Features and their files (client `messenger-src/src/`, server inside p2server.tgz)

| Feature | Client | Server |
|---|---|---|
| Server connection, live updates, encryption keys (Keys) | data.js | p2_utils.js |
| Layout, chat list, tab bar / side rail | app.js, ui.js, style.css | |
| A conversation, composer, video posters | chat.js | p2_msgpush.pb.js (push without text) |
| Contacts, profiles, groups, call history | people.js | p2_friends, p2_social, p2_calls |
| Login, sign-up, two-step email code | auth.js | p2_mail.pb.js, p2_mailtexts.js |
| Settings, privacy policy (contact `website@paul2.org`) | settings.js, prefs.js | |
| Calls, mini window, pop-out, screen share | call.js | p2_calls.pb.js, coturn |
| E2E photos/videos/stories/groups, on-device nudity check | media.js, vendor/nsfw | p2_media.pb.js |
| Ticks, stories, link previews, official chat, Admin, reports | more.js | p2_round3.pb.js |
| Typing dots, "viewing" (no alerts for open chat) | presence.js | p2_round4.pb.js |
| Feedback button | feedback.js | p2_round4.pb.js |
| GIF search (KLIPY, "Powered by KLIPY") | gifs.js | p2_round4.pb.js (key) |
| Remind me later | remind.js | p2_reminders.pb.js |
| Kovi assistant (own tab) | ai.js | p2_ai.pb.js + ai/p2ai.py, p2more.py, p2facts.py |
| Directions map (MapLibre + OpenFreeMap) | nav.js, vendor/maplibre.js | p2_route.pb.js |
| Dictation (follows app language) | dictate.js | ai/p2stt.py |
| Device linking with QR | link.js, vendor/qr.js | |
| PIN chat backup | backup.js | p2_backup.pb.js, p2_backup_util.js |
| Invite friends + Ambassador | invite.js | p2_invites.pb.js, p2_invite_util.js |
| Translations | i18n.js + i18n/ | |
| Push alerts, notification taps | sw.js (repo root) | imgcheck/imgcheck.py sends web push |

Notes:
- **E2E**: ECDH P-256 + AES-GCM in the browser. Text is an `e1.`/`g1.` envelope; the server
  rejects unencrypted messages. Private key is in localStorage `paul2-e2e-<uid>`, public key in
  `users.pubkey`. Groups have a secret key wrapped per member (`groups.gkeys`). Media files are
  encrypted before upload (`messages.enc`, `stories.enc`). Reports send the readable content to
  mods on purpose. Never add a feature that sends message text or media to the server unencrypted.
- **PIN backup**: exactly 4 digits. PBKDF2-SHA256 1,000,000 rounds in the browser plus a server
  share from `p2_backup.key`. 10 wrong PINs delete the backup. Linking a device is optional.
- **Kovi**: free, no paid API. Sums, weather (Open-Meteo), time are answered exactly without
  the model; facts use a small local model (Qwen 0.8B via llama.cpp) + Wikipedia. Rate limits
  30/h and 150/day per user. Answers in the user's language. Internal code still says
  `vega`/`ai` in places (old name); the user-facing name is Kovi.
- **Push**: web push (VAPID) from the server; calls ring for 75 s. Push never contains message
  text.
- **Analytics**: GoatCounter (paul2.goatcounter.com) via `stat()` in data.js, paths without ids.

## 8. Paul2's rules (follow these strictly)

1. **Look professional**, like WhatsApp / Signal: clean, easy to find your way. Not playful,
   not hand-drawn (the hand-drawn style is only for Paul2's games, not this site).
2. **Send screenshots every time something visual changes** (phone and desktop; Italian too
   when texts changed). Show before asking to publish.
3. **Wait for Paul2 to say "publish"** before merging a PR. A PR is fine to open without asking.
4. Tab bar and rail icons are in the **text colour** (no coloured or white icons), active tab
   gets a grey pill.
5. On phones the tab bar is a **floating frosted rounded pill** at the bottom. Do not dock it
   or change that again.
6. **No "free" / "no ads" lines** scattered through the app. Don't add new ones.
7. **No raccoon / mascot** anywhere on paul2.org. Logo = the talk-bubble mark (logo.svg).
8. **Italian is always included**, with all 6 languages, for every new text, also server texts.
9. No email support link in the app; the feedback button is the contact. The only email shown
   is `website@paul2.org`, in the privacy policy.
10. Real GIFs (KLIPY), not drawn stickers. Join buttons: text only, no icon.
11. Paul2 is an adult developer; explain steps simply (Paul2 is not a server expert) and give
    exact commands to type.
12. Marketing is mainly on X, done by Paul2 personally (serious, professional individual dev).

## 9. Checklist: adding a feature

1. Read the relevant files from section 7. Check `git log` for how similar features were built.
2. Client: edit `messenger-src/src/...` (new file -> add to `order` in build.py).
3. Texts: add English to `i18n/keys.json` with the next free number, then a line in **each** of
   `nl.txt fr.txt de.txt ro.txt it.txt`; run `python3 i18n.py`.
4. Server (if needed): extract p2server.tgz, add a hook in `pb_hooks/` and/or a **new**
   migration with a higher timestamp, mind the gotchas in section 4, repack with the same file
   list, add any capability to `/api/p2/caps`, and make the client fall back when it's missing.
5. Keep E2E: nothing readable goes to the server except what is already listed as readable.
6. `python3 build.py`, test with mock.js in a test copy (two tabs for chats/calls), phone and
   desktop, light and dark, at least English and Italian.
7. Screenshot every visual change and show Paul2.
8. Commit source + built `index.html` (+ `p2server.tgz`) on a branch, open a PR, say whether it
   needs p2update.
9. After Paul2 says "publish": squash-merge, wait ~10 min, then Paul2 runs `p2update` if needed.
   Check `/api/health` and `/p2diag/log.txt` if something fails.

## 10. Never

- Never commit secrets (API keys, SMTP passwords, VAPID private key, TURN secret, admin login,
  `p2_backup.key`). They live only on the server or in the PocketBase dashboard.
- Never delete `p2_backup.key`, `pb_data/`, or user data, and never force-push `main`.
- Never edit `index.html` by hand or commit it with mock.js inside.
- Never merge without Paul2's "publish".

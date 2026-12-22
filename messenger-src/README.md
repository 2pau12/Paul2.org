# Nefima Messenger source

**The site is offline since Dec 22, 2026.** `OFFLINE` in this folder says what that changes and how to bring it back.

`index.html` in the repo root is built from these files. Don't edit it by hand.

- `src/` the app: `data.js` (server, live updates, encryption), `app.js` (layout, chat list),
  `chat.js` (a conversation), `people.js` (contacts, profiles, groups, call history),
  `settings.js`, `auth.js` (log in, sign up, two-step code), `call.js` (calls), `style.css`.
- `src/legal.js`: the privacy policy and the rules in all six languages. Change it (and its date) whenever the
  app or server starts to store, send or show something new.
- `i18n/` translations: `keys.json` holds the English texts, `nl.txt`, `fr.txt`, `de.txt`, `ro.txt`
  hold one `number|translation` per line. Run `python3 i18n.py` after changing them.
- Build: `python3 build.py` (writes `../index.html`).
- Local test without the server: put `mock.js` in a `<script>` right after `<body>` and open
  `index.html?as=paul2` (or `?as=mila` in a second tab). Password for every test account: `password`,
  email code: `123456`.
- Chess (`src/chess.js`, rules in `src/chess-rules.js`, pieces in `src/chess-pieces.js`): a challenge is an
  encrypted chat message pointing at a game in the server's `chess` collection. The server
  (`pb_hooks/p2_chess.pb.js` in p2server.tgz) checks every move with a COPY of `src/chess-rules.js`
  saved as `pb_hooks/p2_chess_rules.js`: change both together. Test: `node tests/chess.cjs`.
  For local tests load `src/chess-rules.js` in a `<script>` before `mock.js`.

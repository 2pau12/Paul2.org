# Paul2 Messenger source

`index.html` in the repo root is built from these files. Don't edit it by hand.

- `src/` the app: `data.js` (server, live updates, encryption), `app.js` (layout, chat list),
  `chat.js` (a conversation), `people.js` (contacts, profiles, groups, call history),
  `settings.js`, `auth.js` (log in, sign up, two-step code), `call.js` (calls), `style.css`.
- `i18n/` translations: `keys.json` holds the English texts, `nl.txt`, `fr.txt`, `de.txt`, `ro.txt`
  hold one `number|translation` per line. Run `python3 i18n.py` after changing them.
- Build: `python3 build.py` (writes `../index.html`).
- Local test without the server: put `mock.js` in a `<script>` right after `<body>` and open
  `index.html?as=paul2` (or `?as=mila` in a second tab). Password for every test account: `password`,
  email code: `123456`.

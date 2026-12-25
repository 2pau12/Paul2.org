# The nonstop live stream

Draws the sky as it is right now, without a browser, and sends it to YouTube day and night: one real plane after the other, the space station, satellites with odd names, a town, the next rocket.

- `run.py` keeps it running on the server (systemd: paul2-stream, installed by setup.sh in p2server.tgz). `on.json` switches it on and off and says whether it goes to YouTube or is only a test. A change here is live a few minutes after it is merged.
- `live.py` picks the scenes, `show.py` draws them, `earth.py` the ground, `ink.py` letters and pictures, `sky.py` asks for planes and satellites.
- `chat.py` reads towns out of the chat (needs the key `ytchat` and `channel` in on.json). Only names out of our own list are shown, never words or names of viewers. `chattest.py` tries it out against a pretended YouTube.
- Keys: `echo KEY | python3 lab/sky/tools/lock.py youtube` (stream key), `ytchat` (key for the YouTube Data API). Never in clear.
- How it does: https://oradaro.com/live/stream.json and stream.jpg, new every minute. `ahead` should be about 12, `twice` (pictures shown twice because it was too slow) about 0. `past`: the last ten times it began anew and why; `whole` and `most`: memory in MB with its ffmpegs (at most 800 allowed).
- Pictures of the Earth and the music: branch `stream-ground`. The description of the video has to name the music (CC BY 4.0).
- When words.js, things.js or brand.js change: `node export.mjs .. tables.json`.
- Requests: one /now/planes for each plane or town, /now/flight at most four times an hour (the visitors need that share).

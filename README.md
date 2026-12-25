# Pictures and music for the live stream of oradaro.com

`lab/sky/stream` on the main branch draws the stream. The server loads these two files once and puts them together: `cat ground-1.tar.a ground-1.tar.b > ground-1.tar`.

- g2: the Earth by day and by night, from NASA's Blue Marble (August 2004) and Black Marble (2016), cut into squares. Borders and coasts: Natural Earth (world-atlas).
- m4a: music by Scott Buckley, released under CC-BY 4.0, www.scottbuckley.com.au: 'Cirrus', 'First Snow', 'Hymn to the Dawn', 'Meanwhile', 'Moonlight', 'Permafrost'. Made equally loud and packed as AAC.

A new version gets a new number (ground-2...), and `T=` in setup.sh (p2server.tgz) is changed with it.

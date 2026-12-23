#!/usr/bin/env python3
"""Moves the page to its own name: python3 lab/sky/tools/domain.py oradaro.com
Before that the A records of the domain (@ and www) must point to the server. It then gets its certificate by itself, and the
old test address leads to the new name. Still by hand: the sender of the emails, "Log in with Google", the visitor counter."""
import pathlib
import re
import sys

PAGE, name = pathlib.Path(__file__).resolve().parents[1], sys.argv[1].lower()
if not re.fullmatch(r"([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}", name) or name.startswith("www."):
    raise SystemExit("That is not the name of a domain: " + name)
(PAGE / "hosts.txt").write_text(f"{name}\nwww.{name}\n")
for file in ["index.html"] + [d + f for d in ("", "de/", "nl/", "fr/", "ro/") for f in ("rules.html", "privacy.html", "credits.html")]:  # confirm.html and lost.html stay out of the search engines
    f = PAGE / file
    s = f.read_text().replace('<meta name="robots" content="noindex">', f'<link rel="canonical" href="https://{name}/{file if file != "index.html" else ""}">')
    f.write_text(re.sub(r'(<link rel="canonical" href="|<meta property="og:(?:url|image)" content=")https://[^/"]+/', rf"\1https://{name}/", s))
print(f"{name} it is. Look at the changes with git diff, then merge them.")

"""Makes data/ports.txt: the airports of the search. From the list of the people of Virtual Radar Server (CC0), as server/p2sky.py keeps it for the routes.

  python3 lab/sky/tools/ports.py /opt/paul2/sky/ways.sqlite        or ways.sqlite of a local helper, see get_ways() there

One line for each airport that at least two flight numbers go to, the busiest first:  its three letters|its four|town|name|country|latitude|longitude
The name is only what tells it apart from others: Heathrow. Where people know the airport only by its town it is empty."""
import os
import sqlite3
import sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "ports.txt")
with sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True) as c:
    rows = c.execute("select iata, code, town, name, land, lat, lon from ports where iata != '' and used > 1 order by used desc, code").fetchall()
CLOSED = {"EDDT", "LLSD", "LLET", "EGPM", "EFHF", "EGMH", "CYZD", "KISN", "VDPP", "VDSR"}  # nobody lands there any more, but old flight numbers still go there: Berlin Tegel, Tel Aviv Sde Dov, Eilat, Scatsta, Malmi, Manston, Downsview, Williston, and the old ones of Phnom Penh and Siem Reap
rows = [r for r in rows if r[1] not in CLOSED]
own = lambda iata, town, name: "" if iata == "FRA" or name.lower() == town.lower() else name.strip(" ,-")  # noqa: E731 - "Frankfurt am-Main"
rows = [(r[0], r[1], r[2], own(r[0], r[2], r[3]), *r[4:]) for r in rows]
if len(rows) < 2500:
    sys.exit(f"only {len(rows)} airports")
with open(OUT, "w") as f:
    f.write("\n".join("|".join(str(round(v, 2)) if isinstance(v, float) else v.replace("|", " ") for v in r) for r in rows) + "\n")
print(len(rows), "airports,", os.path.getsize(OUT), "bytes")

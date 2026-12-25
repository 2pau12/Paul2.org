#!/usr/bin/env python3
"""The list of airports and flight numbers (get_ways in server/p2sky.py): are the airports it has in the wrong place put right, and is a list
of an older kind made again at once?   python3 tools/waystest.py      about 10 seconds, nothing online is asked"""
import csv
import gzip
import io
import os
import shutil
import sqlite3
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = tempfile.mkdtemp()
os.environ.update(P2SKY_DIR=D, P2SKY_SITE="0", P2SKY_FI_KEY="")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, "server"))
import p2sky as P  # noqa: E402

P.say, bad, asked = lambda *_: None, 0, []


def ok(name, x, got=""):
    global bad
    bad += not x
    print("ok   " if x else "WRONG", name, "" if x else str(got)[:300])


def packed(rows):
    f = io.StringIO()
    csv.writer(f).writerows(rows)
    return gzip.compress(f.getvalue().encode("utf-8-sig"), 1)


HEAD = ["Code", "Name", "ICAO", "IATA", "Location", "CountryISO2", "Latitude", "Longitude", "AltitudeFeet"]
KNOWN = [["FNBJ", "Dr. Antonio Agostinho Neto", "FNBJ", "NBJ", "Luanda", "AO", "9.034678", "13.507194", "500"], ["VAKP", "Kolhapur", "VAKP", "KLH", "Kolhapur", "IN", "74.289444", "16.664722", "1996"],
         ["DTNH", "Enfidha Hammamet", "DTNH", "NBE", "Enfidha", "ES", "36.075832", "10.438611", "21"], ["BKPR", "Pristina", "BKPR", "PRN", "Prishtina", "KS", "42.5728", "21.035801", "1789"],
         ["EHAM", "Amsterdam Schiphol", "EHAM", "AMS", "Amsterdam", "NL", "52.308601", "4.76389", "-11"], ["XXXX", "Nowhere", "XXXX", "", "Nowhere", "NL", "", "", ""]]
PORTS = packed([HEAD, *KNOWN, *([f"Q{i:03d}", f"Port {i}", f"Q{i:03d}", "", f"Town {i}", "FR", str(i % 60), str(i % 170), "10"] for i in range(2100))])
FLIGHTS = packed([["Callsign", "Code", "Number", "AirlineCode", "AirportCodes"], ["DTA651", "DTA", "651", "DTA", "FNBJ-EHAM"], ["KLM1", "KLM", "1", "KLM", "EHAM-BKPR"], *([f"T{i}", "T", str(i), "T", f"Q{i % 1000:03d}-Q{(i + 7) % 1000:03d}"] for i in range(300100)),
                  *([f"U{i}", "U", str(i), "U", f"Q{i:04d}-EHAM"] for i in range(1000, 2100))])


def net(url, headers=None, timeout=25, limit=0):
    asked.append(url.rsplit("/", 1)[1])
    return 200, PORTS if "airports" in url else FLIGHTS, {}


P.get = net
P.guess_usual = lambda: {"x": 1}
P.ways_job()
ok("the list is made", os.path.exists(P.WAYS) and asked == ["airports.csv.gz", "routes.csv.gz"], asked)
with P.Ways() as w:
    at = {k: w.port(k) for k in ("FNBJ", "VAKP", "DTNH", "BKPR", "EHAM")}
ok("Luanda's new airport is in Angola", (at["FNBJ"]["lat"], at["FNBJ"]["lon"], at["FNBJ"]["land"]) == (-9.05, 13.51, "AO"), tuple(at["FNBJ"]))
ok("Kolhapur is in India", (at["VAKP"]["lat"], at["VAKP"]["lon"]) == (16.66, 74.29), tuple(at["VAKP"]))
ok("Enfidha is in Tunisia, Pristina in Kosovo", (at["DTNH"]["land"], at["BKPR"]["land"]) == ("TN", "XK"))
ok("the others stay as they are", (at["EHAM"]["lat"], at["EHAM"]["lon"], at["EHAM"]["ft"], at["EHAM"]["name"]) == (52.308601, 4.76389, -11, "Schiphol"), tuple(at["EHAM"]))
P.ways_job()
ok("it isn't made again the same week", len(asked) == 2, asked)
c = sqlite3.connect(P.WAYS)
c.execute("pragma user_version = 0")
c.commit()
c.close()
P.ways_job()
ok("one of an older kind is made again at once", len(asked) == 4, asked)
os.utime(P.WAYS, (time.time() - 8 * 86400,) * 2)
P.ways_job()
ok("and once a week", len(asked) == 6, asked)
with open(P.WAYS, "wb") as f:
    f.write(b"nonsense" * 100)
P.ways_job()
ok("and when the file is broken", len(asked) == 8 and P.Ways().__enter__().port("EHAM"), asked)
codes = {x.split("|")[1]: x.rstrip("\n").split("|") for x in open(os.path.join(HERE, "data", "ports.txt"), encoding="utf-8")}
ok("the airports of the search are the same", all(k not in codes or tuple(map(float, codes[k][5:7])) == v for k, v in P.PLACED.items()) and all(codes[k][4] == v for k, v in P.LANDS.items()) and "EDDT" not in codes, [codes.get(k) for k in P.LANDS])
names = {("Fort St John", "Fort St.John"): "", ("Iloilo International Airport", "Iloilo City"): "", ("Dallas Fort Worth International", "Dallas-Fort Worth"): "", ("Kalmar", "Kalmar"): "", ("Wilkes Barre Scranton", "Wilkes-Barre"): "Scranton",
         ("London Heathrow", "London"): "Heathrow", ("Nice-Côte d'Azur", "Nice"): "Côte d'Azur", ("Paris Charles de Gaulle", "Paris"): "Charles de Gaulle", ("Santiago-Rosalía de Castro", "Santiago de Compostela"): "Santiago-Rosalía de Castro", ("Any", ""): "Any"}
ok("a name doesn't say its town again", all(P.short(*k) == v for k, v in names.items()), [(k, P.short(*k)) for k, v in names.items() if P.short(*k) != v])
ok("wrong spellings are put right", (P.town_of("KLR", "Kalkmar", "SE"), P.town_of("NAG", "Naqpur", "IN"), P.town_of("AMS", "Amsterdam", "NL")) == ("Kalmar", "Nagpur", "Amsterdam"))
ok("Napoli is only for the search", codes["LIRN"][2:4] == ["Naples", ""] and codes["LIRN"][7:] == ["Napoli"] and len(codes["EGLL"]) == 7, codes["LIRN"])
os.makedirs(os.path.join(D, "site"))
os.symlink(os.path.join(HERE, "data"), os.path.join(D, "site", "data"))
spot = P.spot_at(0, 0, port="NAP")
ok("a small map of Naples airport", spot and spot[0] == "Naples" and spot[4] == "NAP", spot)
spot = P.spot_at(0, 0, port="LHR")
ok("and one of Heathrow", spot and spot[0] == "London|Heathrow", spot)
shutil.rmtree(D, ignore_errors=True)
print("all right" if not bad else f"{bad} WRONG")
sys.exit(bool(bad))

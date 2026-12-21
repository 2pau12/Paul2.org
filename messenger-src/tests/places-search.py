"""Map search: what people say -> the right places, offline with invented places in Zurich (tests/fixtures/zurich-places.json).
Run from the unpacked server's ai/ folder: PYTHONPATH=. python3 <repo>/messenger-src/tests/places-search.py
Paul2, Dec 21: "hey thaleon I'd like to eat some schnitzel today", "where can I buy toilet paper", "I want to go swimming",
"let's go to Walibi" (with the way by car, on foot or by bike), house numbers."""
import json, os, re, sys
import p2ai, p2more, p2places as P

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = json.load(open(os.path.join(HERE, "fixtures", "zurich-places.json")))["elements"]
p2more.H = P.H = p2ai
P.M = p2more
asked = []


def fake_overpass(q, budget=24):
    """Answers like an Overpass server would, from the invented places."""
    asked.append(q)
    m = re.match(r"\[out:json\]\[timeout:\d+\];(node|way|relation)\((\d+)\);out center tags;$", q)
    if m:
        return {"elements": [e for e in FIX if e["type"] == m.group(1) and str(e["id"]) == m.group(2)]}
    out, seen = [], set()
    for sel, area in re.findall(r"nwr((?:\[[^\]]*\])+)\(([^)]*)\);", q):
        s, w, n, e = map(float, area.split(","))
        filters = re.findall(r'\["([^"]+)"(?:(=|~|!~)"([^"]*)")?\]', sel)
        for el in FIX:
            la = el.get("lat", (el.get("center") or {}).get("lat"))
            lo = el.get("lon", (el.get("center") or {}).get("lon"))
            if not (s <= la <= n and w <= lo <= e):
                continue
            tg = el["tags"]
            ok = True
            for k, op, v in filters:
                x = tg.get(k)
                if op == "":
                    ok = x is not None
                elif op == "=":
                    ok = x == v
                elif op == "~":
                    ok = x is not None and re.search(v, x) is not None
                elif op == "!~":
                    ok = x is None or re.search(v, x) is None
                if not ok:
                    break
            if ok and el["id"] not in seen:
                seen.add(el["id"])
                out.append(el)
    return {"elements": out}


NOM = {
    "walibi": [{"osm_type": "way", "osm_id": 123456, "lat": "50.7006", "lon": "4.5925", "category": "tourism", "type": "theme_park", "name": "Walibi Belgium",
                "importance": 0.45, "address": {"road": "Boulevard de l'Europe", "house_number": "100", "postcode": "1300", "town": "Wavre"},
                "extratags": {"opening_hours": "Apr-Oct: 10:00-18:00", "website": "https://www.walibi.be"}}],
    "limmatquai 52": [{"osm_type": "node", "osm_id": 777, "lat": "47.3721", "lon": "8.5435", "category": "place", "type": "house", "name": "",
                       "importance": 0.0001, "address": {"road": "Limmatquai", "house_number": "52", "postcode": "8001", "city": "Zürich"}, "extratags": {}}],
}
nom_asked = []


def fake_nominatim(path, params, timeout=10):
    nom_asked.append((path, dict(params)))
    q = P.fold(params.get("q", ""))
    return NOM.get(q, [])


P.M.overpass = fake_overpass
P.nominatim = fake_nominatim
P.tz_at = lambda lat, lon: "Europe/Zurich"
p2ai.geocode = lambda name, lang: {"lat": 47.3732, "lon": 8.5410, "label": "Zürich, CH", "tz": "Europe/Zurich"} if P.fold(name) in ("zurich", "zuerich") else {}
HERE_LOC = {"lat": 47.3720, "lon": 8.5420}


def s(q, **kw):
    b = {"q": q, "lang": kw.pop("lang", "en"), "at": HERE_LOC, "loc": HERE_LOC}
    b.update(kw)
    return P.search(b)


def names(r):
    return [p["n"] for p in r["places"]]


# 1. "I'd like to eat some schnitzel today" (and Paul2's own spelling): the schnitzel place first, nothing that has no schnitzel
for q in ["hey thaleon id like to eat some schintzel today", "I'd like to eat some schnitzel today", "ich möchte heute Schnitzel essen", "vreau să mănânc un șnițel"]:
    r = s(q)
    assert r["places"] and r["places"][0]["n"] == "Zum Goldenen Schnitzel", (q, names(r))
    assert "Pizzeria Limmatblick" not in names(r), (q, names(r))
    # "today" is about places, but lunch at 13:00 is still today: no "open right now" filter
    assert r["intent"]["dish"] == "schnitzel" and r["intent"]["open"] is False, (q, r["intent"])
    assert P.is_place_q(q), q
# "open now" still asks for what's open right now; a day word inside "let's go to" doesn't hide the place
assert P.understand("is there a pizzeria open now")["open"] is True
assert P.understand("pizza tonight")["open"] is False and P.is_place_q("pizza tonight")
for q in ["laten we vandaag naar Walibi gaan", "let's go to Walibi today", "lass uns heute nach Walibi fahren", "andiamo a Walibi oggi", "laten we naar Walibi gaan"]:
    u = P.understand(q)
    assert u["go"] and u["target"] == "walibi", (q, u)
# 2. "where can I buy toilet paper": supermarkets, a corner shop and the chemist, not restaurants
for q in ["where can I buy toilet paper", "waar kan ik wc-papier kopen", "où puis-je acheter du papier toilette", "wo kann ich Klopapier kaufen",
          "unde pot cumpăra hârtie igienică", "dove posso comprare la carta igienica"]:
    r = s(q)
    ks = {p["k"] for p in r["places"]}
    assert ks and ks <= {"supermarket", "convenience", "chemist", "variety_store", "general", "discount", "household"}, (q, ks)
    assert "Drogerie Sonnenschein" in names(r) and "Kiosk 24" in names(r), (q, names(r))
# 3. "I want to go swimming": public pools only (not the private garden pool), and Thaleon should show the way
r = s("I want to go swimming")
assert r["intent"]["go"] and r["intent"]["cat"] == "swim", r["intent"]
assert set(names(r)) == {"Hallenbad Limmat", "Seebad Utoquai"}, names(r)
r = s("ik wil gaan zwemmen met de fiets")
assert r["intent"]["mode"] == "bike" and r["intent"]["go"], r["intent"]
# 4. "let's go to Walibi" (even typed "walllibi"): Walibi Belgium by name; by car when asked
r = s("lets go to walllibi")
assert names(r)[0] == "Walibi Belgium" and r["intent"]["go"] and r["intent"].get("named"), (names(r), r["intent"])
assert any(a[1]["q"] == "walibi" for a in nom_asked), "tried again without the extra letters"
r = s("let's go to Walibi by car")
assert r["intent"]["mode"] == "car", r["intent"]
r = s("emmène-moi à Walibi en voiture", lang="fr")
assert names(r)[0] == "Walibi Belgium" and r["intent"]["mode"] == "car"
# 5. a street address with a house number
r = s("take me to Limmatquai 52")
assert r["places"] and r["places"][0]["n"] == "Limmatquai 52, 8001 Zürich" and r["places"][0].get("addr"), r["places"][:1]
assert r["intent"]["go"]
r = s("Limmatquai 52")
assert r["places"][0]["n"].startswith("Limmatquai 52"), names(r)
# 6. the nearest one is sorted by distance; a kind inside "take me to the nearest ..." is not a name
r = s("take me to the nearest restaurant")
d = [p["d"] for p in r["places"]]
assert d == sorted(d) and r["intent"]["nearest"] and r["intent"]["go"] and not r["intent"].get("named"), (d[:5], r["intent"])
# 7. a cuisine and a brand-like name: "pizza hut" keeps only pizza places with "hut" in the name (none here) -> falls back to a name search
r = s("pizza")
assert names(r)[0] == "Pizzeria Limmatblick", names(r)
r = s("sushi near me")
assert names(r)[0] == "Sushi Kaze", names(r)
r = s("vegan")
assert set(names(r)) >= {"Green Bowl", "Pizzeria Limmatblick"}, names(r)
assert "Sushi Kaze" not in names(r)
# 8. the map chips without words: places to eat by default, a category when one is picked
r = s("", bbox=[47.36, 8.52, 47.39, 8.56])
assert {p["k"] for p in r["places"]} <= {"restaurant", "fast_food", "food_court"} and len(r["places"]) >= 14, names(r)
r = s("", bbox=[47.36, 8.52, 47.39, 8.56], cat="cafe")
assert {p["k"] for p in r["places"]} <= {"cafe", "ice_cream"} and "Gelateria Dolce" in names(r)
# 9. "pizza in Zurich" moves the map there
r = s("pizza in Zürich", at={"lat": 50.85, "lon": 4.35}, loc=None)
assert r.get("area", {}).get("label") == "Zürich, CH" and names(r)[0] == "Pizzeria Limmatblick", r.get("area")
# 10. unnamed places get their brand or operator as a name (petrol station, cash machine)
r = s("I need petrol")
assert names(r) == ["Petrolino"], names(r)
# 11. one place with everything the map data has (opening hours, menu link, phone, wheelchair)
dt = P.detail({"id": "n9000000"})
assert dt["place"]["n"] == "Zum Goldenen Schnitzel" and dt["place"]["m"].endswith("/menu") and dt["place"]["wc"] == "yes", dt
assert dt["tz"] == "Europe/Zurich"
# 12. Thaleon's chat: a recommendation that asks before showing the way, a list for shopping, the way for "let's go"
r = P.chat("I'd like to eat some schnitzel today", "en", HERE_LOC)
assert r["asked"] and r["pick"] == 0 and r["places"][0]["name"] == "Zum Goldenen Schnitzel" and "schnitzel" in r["text"], r["text"]
assert r["acts"][0]["go"].startswith("#/map/s/")
r = P.chat("where can I buy toilet paper", "en", HERE_LOC)
assert r["text"].startswith("You can get toilet paper here"), r["text"]
r = P.chat("let's go to Walibi by car", "en", HERE_LOC)
assert r["nav"] and r["travel"] == "car" and r["places"][0]["name"] == "Walibi Belgium", r
r = P.chat("I want to go swimming", "nl", None)
assert r.get("need") == "loc", r
assert P.chat("what is a schnitzel?", "en", HERE_LOC) is None
assert P.chat("what's the weather in Paris tomorrow", "en", HERE_LOC) is None
assert P.chat("call Mila", "en", HERE_LOC) is None
# 13. cells: the second search in the same area doesn't ask the public servers again
n = len(asked)
s("pizza")
s("", bbox=[47.36, 8.52, 47.39, 8.56])
assert len(asked) == n, asked[n:]
print("places-search: all good")

# 14. through Thaleon's whole answer. The Map was removed (Paul2, Dec 21), so "go to Walibi" (directions) no longer
# gets places with a route; "go to YouTube" stays a link and shops/restaurants still come as places.
a = p2ai.answer("let's go to Walibi", [], "en", loc=HERE_LOC)
assert not a.get("nav"), a
a = p2ai.answer("go to youtube", [], "en", loc=HERE_LOC)
assert not a.get("places") and "youtube" in json.dumps(a).lower(), a
a = p2ai.answer("where can I buy toilet paper?", [], "en", loc=HERE_LOC)
assert a["places"] and a["kind"] == "food", a
a = p2ai.answer("ik heb zin in schnitzel vandaag", [], "nl", loc=HERE_LOC)
assert a["places"][0]["name"] == "Zum Goldenen Schnitzel" and a["text"].startswith("Voor schnitzel"), a["text"]
print("places-search: Thaleon answers too")

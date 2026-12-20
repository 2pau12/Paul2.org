"""What's on the person's Plan for a day, said out loud.

Mirrors the Plan app's own morning summary (briefData in athena/learn.js): sessions of every plan
that day, tests and goals in the next 3 days, the person's own plans ("party 20:00-23:00") and
flashcards that are due.
"""
from datetime import date, timedelta


def _d(s):
    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def _type(e):
    t = (e or {}).get("type")
    return t if t in ("goal", "language", "chess", "fitness") else "test"


def day_data(state, day):
    projects = state.get("projects") or []
    ds = day.isoformat()
    items = []
    for p in projects:
        for s in (p.get("plan") or {}).get("sessions") or []:
            if s.get("date") == ds and not s.get("done"):
                items.append(s)
    items.sort(key=lambda s: s.get("start") or "")

    def live(p):
        for s in (p.get("plan") or {}).get("sessions") or []:
            sd = _d(s.get("date"))
            if not s.get("done") and sd and day <= sd <= day + timedelta(days=7):
                return True
        return p.get("id") == state.get("active")

    tests = []
    for p in projects:
        if not live(p):
            continue
        for e in p.get("exams") or []:
            ed = _d(e.get("date"))
            if ed and day < ed <= day + timedelta(days=3) and _type(e) in ("test", "goal", "language"):
                tests.append(e)
    tests.sort(key=lambda e: e.get("date"))

    plans = []
    for p in projects:
        for x in (p.get("settings") or {}).get("plans") or []:
            if x.get("date") == ds:
                plans.append(x)
    plans.sort(key=lambda x: x.get("from") or "")

    cards = 0
    for p in projects:
        for deck in p.get("decks") or []:
            for c in deck.get("cards") or []:
                if not c.get("due") or c["due"] <= ds:
                    cards += 1
    minutes = sum(int(s.get("min") or 0) for s in items)
    return {"items": items, "tests": tests, "plans": plans, "cards": cards, "minutes": minutes}


def _dur(m):
    h, m = divmod(int(m), 60)
    if h and m:
        return "%d hour%s %d minutes" % (h, "" if h == 1 else "s", m)
    if h:
        return "%d hour%s" % (h, "" if h == 1 else "s")
    return "%d minutes" % m


def _time(hm):
    """'09:00' -> '9', '14:30' -> '14:30' (reads naturally out loud)."""
    try:
        h, m = hm.split(":")
        return str(int(h)) if m == "00" else "%d:%s" % (int(h), m)
    except (ValueError, AttributeError):
        return str(hm)


def say_day(state, day, today):
    """A short spoken summary of one day of the Plan."""
    if not state or not state.get("projects"):
        return "Your Plan is empty. You can set it up in Paul2."
    b = day_data(state, day)
    which = "today" if day == today else ("tomorrow" if day == today + timedelta(days=1) else day.strftime("on %A"))
    parts = []
    n = len(b["items"])
    if n == 0:
        parts.append("Nothing is planned %s." % which)
    else:
        lead = "You have one session %s, %s" if n == 1 else "You have %d sessions %s, %s in total"
        parts.append((lead % (which, _dur(b["minutes"])) if n == 1 else lead % (n, which, _dur(b["minutes"]))) + ".")
        spoken = []
        for s in b["items"][:5]:
            what = s.get("title") or "a session"
            if s.get("topic") and s.get("topic") != what:
                what += ", " + s["topic"]
            spoken.append("at %s, %s" % (_time(s.get("start", "")), what))
        if spoken:
            parts.append("; ".join(spoken).capitalize() + ".")
        if n > 5:
            parts.append("And %d more." % (n - 5))
    for x in b["plans"][:3]:
        parts.append("You also have %s from %s to %s." % (x.get("what") or "plans", _time(x.get("from", "")), _time(x.get("to", ""))))
    for e in b["tests"][:2]:
        gap = (_d(e["date"]) - day).days
        parts.append("%s is %s." % (e.get("title") or "A test", "tomorrow" if gap == 1 else "in %d days" % gap))
    if b["cards"]:
        parts.append("%d flashcard%s due." % (b["cards"], " is" if b["cards"] == 1 else "s are"))
    return " ".join(parts)

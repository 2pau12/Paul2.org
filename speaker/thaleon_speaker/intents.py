"""What the person asked for, for the things the speaker does itself.

Everything that isn't one of these goes to Thaleon (the AI on Paul2), which answers questions,
explains things, does sums, tells the weather anywhere, and more.
"""
import re
from datetime import timedelta

_NUM = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
        "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "forty five": 45,
        "fifty": 50, "sixty": 60, "ninety": 90, "a": 1, "an": 1, "half an": 0.5, "a half": 0.5}


def clean(text):
    t = text.lower().strip()
    t = re.sub(r"[“”\"!?.,;:]+", " ", t)
    t = re.sub(r"^(?:hey |ok |okay |hi )?(?:th?al+[a-z]*on|th?al+[a-z]* on|tally on)\b\s*", "", t)
    t = re.sub(r"^(?:please |can you |could you |would you |will you )+", "", t)
    t = re.sub(r"\s+please$", "", t)
    return re.sub(r"\s+", " ", t).strip()


def number(s):
    s = s.strip()
    if re.fullmatch(r"\d+(?:[.,]\d+)?", s):
        return float(s.replace(",", "."))
    return _NUM.get(s)


def duration(text):
    """'10 minutes', 'an hour and a half', '90 seconds' -> timedelta, or None."""
    total, found = 0.0, False
    for amount, unit in re.findall(r"(\d+(?:[.,]\d+)?|half an|a half|an|a|[a-z]+(?: five)?)\s+(hours?|minutes?|mins?|seconds?|secs?)", text):
        n = number(amount)
        if n is None:
            continue
        found = True
        total += n * (3600 if unit.startswith("h") else 60 if unit.startswith("m") else 1)
    if re.search(r"\band a half\b", text) and found:
        unit = re.search(r"(hours?|minutes?)\s+and a half", text)
        if unit:
            total += 1800 if unit.group(1).startswith("h") else 30
    return timedelta(seconds=total) if found and total > 0 else None


def parse(text):
    """Returns (intent, details) or ("ask", {"q": text})."""
    t = clean(text)
    if not t:
        return "nothing", {}
    # ---- stopping, music control
    if re.fullmatch(r"(?:stop|cancel|never ?mind|shut up|be quiet|quiet|silence|enough|forget it|nothing)(?: it| that| the music| music)?", t):
        return "stop", {}
    if re.fullmatch(r"(?:pause|pause (?:the )?music|pause spotify|hold on)", t):
        return "pause", {}
    if re.fullmatch(r"(?:resume|continue|unpause|play|keep playing|resume (?:the )?music|continue (?:the )?music|play music)", t):
        return "resume", {}
    if re.fullmatch(r"(?:next|skip|next (?:song|track)|skip (?:this )?(?:song|track)?)", t):
        return "next", {}
    if re.fullmatch(r"(?:previous|back|go back|previous (?:song|track)|last song|play (?:the )?(?:previous|last) song)", t):
        return "previous", {}
    if re.fullmatch(r"(?:what(?:'s| is) (?:this|playing|this song|the song|that song)|what song is (?:this|playing)|who (?:is this|sings this))", t):
        return "now_playing", {}
    m = re.fullmatch(r"(?:shuffle|turn on shuffle|shuffle on)|(?:turn off shuffle|shuffle off|stop shuffling)", t)
    if m:
        return "shuffle", {"on": not ("off" in t or "stop" in t)}
    # ---- volume
    m = re.fullmatch(r"(?:set (?:the )?)?volume (?:to )?(\w+)(?: percent)?|(?:turn it|turn the volume) (?:to )?(\w+)", t)
    if m:
        n = number(m.group(1) or m.group(2))
        if n is not None:
            return "volume", {"to": int(n * 10 if n <= 10 else n)}
    if re.fullmatch(r"(?:turn (?:it|the volume|the music) up|volume up|louder|(?:a bit|little) louder|speak up|increase (?:the )?volume)", t):
        return "volume", {"by": 15}
    if re.fullmatch(r"(?:turn (?:it|the volume|the music) down|volume down|quieter|(?:a bit|little) quieter|softer|lower (?:the )?volume|decrease (?:the )?volume)", t):
        return "volume", {"by": -15}
    # ---- playing music
    m = re.fullmatch(r"(?:play|put on|shuffle)\s+(?:me\s+)?(?:some\s+)?(.+?)(?:\s+on spotify)?", t)
    if m and not re.match(r"(?:a game|chess|with me)\b", m.group(1)):
        what = m.group(1).strip()
        shuffle = t.startswith("shuffle")
        if re.fullmatch(r"(?:my )?(?:liked songs|favorites|favourites|favourite songs|favorite songs|saved songs|my music)", what):
            return "play", {"liked": True, "shuffle": True}
        pm = re.fullmatch(r"(?:my |the )?playlist (?:called |named )?(.+)|(?:my )(.+?) playlist", what)
        if pm:
            return "play", {"q": (pm.group(1) or pm.group(2)).strip(), "kind": "playlist", "shuffle": shuffle}
        km = re.fullmatch(r"(?:the )?(album|song|artist|podcast)\s+(.+)", what)
        if km:
            return "play", {"q": km.group(2).strip(), "kind": km.group(1), "shuffle": shuffle}
        if re.fullmatch(r"(?:music|something|songs?)", what):
            return "play", {"liked": True, "shuffle": True}
        return "play", {"q": re.sub(r"^(?:the )?song ", "", what), "kind": None, "shuffle": shuffle}
    # ---- calls
    if re.fullmatch(r"(?:hang up|end (?:the )?call|stop (?:the )?call|bye(?: bye)?|goodbye)", t):
        return "hang_up", {}
    if re.fullmatch(r"(?:answer|pick up|accept|answer (?:the |it|the call)?|pick it up|yes answer)", t.strip()):
        return "answer", {}
    if re.fullmatch(r"(?:decline|reject|don't answer|do not answer|ignore (?:it|the call))", t):
        return "decline", {}
    m = re.fullmatch(r"(?:call|ring|phone|dial|video call|voice call)\s+(.+?)(?:\s+on paul ?2| on paul two)?", t)
    if m:
        return "call", {"who": m.group(1).strip()}
    # ---- timers
    m = re.search(r"\b(?:set (?:a |an )?)?timer (?:for )?(.+)|\b(.+?) timer\b", t)
    if m and re.search(r"\btimer\b", t) and not re.search(r"\b(?:cancel|stop|delete|remove|how (?:much|long))\b", t):
        d = duration(m.group(1) or m.group(2) or "")
        if d:
            return "timer", {"in": d}
    if re.search(r"\b(?:cancel|stop|delete|remove)\b.*\btimers?\b", t):
        return "timer_cancel", {}
    if re.search(r"\bhow (?:much time|long)\b.*\b(?:left|timer)\b", t):
        return "timer_left", {}
    # ---- time, day, summary, plan
    if re.fullmatch(r"(?:what(?:'s| is) the time|what time is it(?: now)?|time|the time)", t):
        return "time", {}
    if re.fullmatch(r"(?:what(?:'s| is) (?:the )?(?:date|day)(?: today)?|what day is it(?: today)?|what is today's date)", t):
        return "date", {}
    if re.fullmatch(r"(?:good morning|morning|morning summary|(?:give me )?(?:my|the) (?:morning )?(?:summary|briefing|brief)|brief me|how does my day look|what(?:'s| is) my day(?: like)?|start my day)", t):
        return "morning", {}
    m = re.search(r"\b(?:on|in) my (?:plan|planning|schedule|agenda|calendar)\b|\bwhat(?:'s| is| do i have)\b.*\b(?:today|tomorrow|planned|plan)\b|\bmy plan\b|\bwhat should i (?:study|do) today\b", t)
    if m:
        day = 1 if "tomorrow" in t else 0
        return "plan", {"day": day}
    # ---- weather without a place: add the home town
    if re.search(r"\b(?:weather|forecast|temperature|rain(?:ing)?|snow(?:ing)?|umbrella|how (?:hot|cold|warm) is it|sunny)\b", t):
        return "weather", {"q": text.strip(), "has_place": bool(re.search(r"\b(?:in|at|for|near) (?!the morning|the evening|the afternoon|tomorrow|today)[a-z]", t))}
    return "ask", {"q": text.strip()}

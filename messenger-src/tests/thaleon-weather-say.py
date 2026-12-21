"""Hey Thaleon says the weather in plain sentences (Paul2, Dec 21: "make it more understandable"), not the table of hours.
Run from the unpacked server's ai/ folder: PYTHONPATH=. python3 thaleon-weather-say.py"""
import datetime as D
import p2ai

d = D.datetime(2026, 12, 21, 9, 40)
day = [(d.replace(hour=h, minute=0), t, k, w) for h, t, k, w in
       [(10, 6, 'cloudy', 3), (12, 8, 'cloudy', 4), (14, 9, 'rain', 6), (15, 9, 'rain', 6), (16, 8, 'cloudy', 5), (20, 6, 'partly', 3), (22, 5, 'clear', 3)]]
s = p2ai.weather_spoken('Brussels', day, 0, 'en')
assert s == "Today in Brussels: cloudy. It's 6 degrees now, going up to 9. Rain is likely in the afternoon, so take an umbrella.", s
assert '°' not in s and '·' not in s and ':00' not in s, "nothing that sounds odd out loud"
for lang in ('nl', 'fr', 'de', 'ro', 'it'):
    x = p2ai.weather_spoken('Brussels', day, 0, lang)
    assert x and 'Brussels' in x and '{' not in x, (lang, x)
cold = [(d.replace(hour=h, minute=0), t, k, w) for h, t, k, w in [(8, -2, 'clear', 2), (12, 1, 'clear', 3), (20, -1, 'snow', 12)]]
s = p2ai.weather_spoken('Cluj', cold, 1, 'en')
assert s.startswith("Tomorrow in Cluj: sunny. Between minus 2 and 1 degrees.") and 'Snow is likely in the evening.' in s and 'windy' in s and 'freezing' in s, s
assert 'meno 2' in p2ai.weather_spoken('Cluj', cold, 1, 'it')
print('weather out loud ok')

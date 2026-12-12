"""Run with PYTHONPATH set to the extracted server's ai directory."""
import io, json, zipfile, tempfile, pathlib, os
from datetime import datetime, timezone, timedelta
from unittest.mock import patch
import p2ai as a

a.p2more.H = a.p2facts.H = a
questions = ["What's your name?",'hoe heet je','comment tu t’appelles','wie heißt du','cum te cheamă','come ti chiami']
langs = ['en','nl','fr','de','ro','it']
page = pathlib.Path(__file__).with_name('page.html.in').read_text()
for l,q in zip(langs,questions):
    assert 'Thaleon' in a.answer(q,[],l)['text']
    labels = page.split('\n'+l+':"')[1].split('"')[0].split('|')
    assert len(labels)==48
    history = [{'r':'u','t':labels[28]}, {'r':'a','t':'15 × 24 = 360'}]
    with patch.object(a,'ask_llm',side_effect=AssertionError):
        ans = a.answer(labels[46],history,l)['text']
        assert '300 + 60 = 360' in ans, (l,ans)
    assert '16' in a.worked('20% of 80',l)
    print(l,ans.splitlines()[0])
class Data(io.BytesIO):
    headers={'Last-Modified':'Wed, 01 Jan 2025 00:00:00 GMT', 'Expires':'Thu, 01 Jan 2037 00:00:00 GMT'}
with tempfile.TemporaryDirectory() as td:
    old=a.CITY_DB
    a.CITY_DB=os.path.join(td,'cities.db')
    fn=os.path.join(td,'cities.zip')
    row=['1','Bruxelles','Bruxelles','Brussel,Brussels,Brüssel','50.85035','4.35178','P','PPLC','BE','','','','','','1250000','','','Europe/Brussels','']
    with zipfile.ZipFile(fn,'w') as z:
        z.writestr('cities500.txt','\t'.join(row)+'\n')
    a.index_cities(fn,a.CITY_DB)
    assert a.geocode('Brüssel, BE','de')['lat']==50.85035
    now=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
    series = [{'time':(now+timedelta(hours=i)).isoformat(),'data':{'instant':{'details':{'air_temperature':13.1,'wind_speed':5}},
              'next_1_hours':{'summary':{'symbol_code':'rainshowers_day'}}}} for i in range(50)]
    with patch.object(a.urllib.request,'urlopen',return_value=Data(json.dumps({'properties':{'timeseries':series}}).encode())) as fetch:
        for l in langs:
            for d in [0,1]:
                r=a.weather_answer('Brussels',d,l)
                assert '13 °C' in r['text'] and a.T[l]['wind'].format(w=18) in r['text'] and 'MET Norway' in r['src']['name'],r
            assert 'Bruxelles' in a.time_answer('Brussel',l)['text']
        assert fetch.call_count==1
        assert 'api.met.no/' in fetch.call_args.args[0].full_url
    a.CITY_DB=old
with patch.object(a,'get_json',return_value={}) as wiki:
    a.wiki_notes('Spiega la fotosintesi','it')
    assert wiki.call_args.args[0].startswith('https://it.wikipedia.org/')
print('PASS')

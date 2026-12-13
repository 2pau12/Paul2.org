"""Run with PYTHONPATH set to the ai directory unpacked from p2server.tgz."""
from unittest.mock import patch
import sqlite3
import tempfile
import unittest
import p2ai as ai


def history(*questions):
    return [msg for q in questions for msg in (dict(r='u', t=q),dict(r='a', t='reply'))]


class Context(unittest.TestCase):
    def setUp(self):
        ai.p2more.H = ai.p2facts.H = ai

    def test_weather(self):
        first = 'Oh, how is the weather in Germany?'
        second = 'And how is it in Belgium?'
        with patch.object(ai,'weather_answer',side_effect=lambda p,d,l:dict(place=p,day=d)), \
             patch.object(ai,'ask_llm',return_value={'text':'new topic'}):
            for standalone in (True,False):
                self.assertEqual(ai.answer(first,[],'en',owner_preview=standalone)['place'],'Germany')
                self.assertEqual(ai.answer(second,history(first),'en',owner_preview=standalone)['place'],'Belgium')
                self.assertEqual(ai.answer('And tomorrow?',history(first,second),'en',owner_preview=standalone),
                                 dict(place='Belgium',day=1))
                self.assertEqual(ai.answer('And in France?',history(first,second,'And tomorrow?'),'en'),
                                 dict(place='France',day=1))
                self.assertEqual(ai.answer('And how does a bicycle work?',history(first),'en')['text'],'new topic')

    def test_scoped(self):
        first='Weather in Germany tomorrow?'
        h=history(first)
        self.assertEqual(ai.local_context('And today?',h,'en'),('weather','Germany',False))
        self.assertEqual(ai.local_context('And what time is it there?',h,'en'),('time','Germany',False))
        for chain in [[],history(first,'Explain gravity'),history(first,'2+2','3+3','4+4')]:
            self.assertIsNone(ai.local_context('And in Belgium?',chain,'en')[0])
        self.assertIsNone(ai.local_context('And what is the capital of Belgium?',h,'en')[0])

    def test_languages(self):
        for q,a,place in [
            ('Weer in Duitsland?', 'En in België?', 'België'),
            ('Wetter in Deutschland?', 'Und wie ist es in Belgien?', 'Belgien'),
            ('Météo en Allemagne?', 'Et en Belgique ?', 'Belgique'),
            ('Meteo in Germania?', 'E in Belgio?', 'Belgio'),
            ('Vremea în Germania?', 'Dar în Belgia?', 'Belgia')]:
            self.assertEqual(ai.local_context(a,history(q),'en'),('weather',place,False))

    def test_geonames(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(ai,'CITY_DB',folder+'/cities'):
            with sqlite3.connect(ai.CITY_DB) as db:
                db.executescript("""
                    CREATE TABLE names(id INTEGER, name TEXT);
                    CREATE TABLE places(id INTEGER,label TEXT,country TEXT,lat REAL,lon REAL,tz TEXT,population INTEGER);
                    INSERT INTO names VALUES(1,'belgium'),(2,'brussels'),(3,'berlin');
                    INSERT INTO places VALUES(1,'Belgium','US',0,0,'UTC',5),
                     (2,'Brussels','BE',0,0,'Europe/Brussels',1),(3,'Berlin','DE',0,0,'Europe/Berlin',2);
                """)
            self.assertEqual(ai.geocode('Belgium','en')['label'],'Brussels, BE')
            self.assertEqual(ai.geocode('Germany','en')['label'],'Berlin, DE')
            self.assertEqual(ai.geocode('Belgium, US','en')['label'],'Belgium, US')
            self.assertEqual(ai.local_context('And in Berlin?',history('Weather in Belgium?'),'en')[1],'Berlin')

    def test_facts(self):
        h=history('What is the capital of Germany?')
        self.assertEqual(ai.country_followup('And Belgium?',h),'capital Belgium')
        self.assertEqual(ai.country_followup('And Belgium?',history('Weather in Germany?')),'And Belgium?')
        self.assertEqual(ai.country_followup('And my home?',h),'And my home?')

    def test_general(self):
        h=history('Draft a thank-you note')
        with patch.object(ai,'generate',return_value={}) as generate,patch.object(ai,'wiki_notes') as wiki:
            ai.ask_llm('Make it shorter',h,'en')
            wiki.assert_not_called()
            self.assertEqual([x['content'] for x in generate.call_args[0][0]['messages'][1:]],
                             ['Draft a thank-you note','reply','Make it shorter'])


if __name__=='__main__':
    unittest.main()

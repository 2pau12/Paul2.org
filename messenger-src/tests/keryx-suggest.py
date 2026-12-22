"""Suggestions while typing in Search (Paul2, Dec 22): what could be meant, for every letter.
Run: python3 keryx-suggest.py <unpacked server>/ai"""
import sys,time,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time());H=3600
def never(*a):raise AssertionError('suggestions never ask the wider index')
k.archive_search=never
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 rows=[('BBC News','en','Talks between Donald Trump and Putin end early','The meeting lasted an hour.',1),
       ('DW','en','What Trump said about Ukraine this week','A short overview.',2),
       ('Al Jazeera','en','Why Ukraine is waiting for a winter truce','Kyiv hopes for talks.',3),
       ('Digi24','ro','Ce spune președintele României despre Ucraina','Declarații la București.',4),
       ('tagesschau','de','Bundestag streitet über den Krieg in der Ukraine','Die Debatte dauerte lange.',5),
       ('VRT NWS','nl','Twee gevangenen ontsnapt uit gevangenis van Haren','De politie zoekt hen.',6),
       ('The Brussels Times','en','Inmates escape from Belgian prison in Haren','Two prisoners broke out.',7),
       ('ANSA','it','Il governo di Giorgia Meloni approva la manovra','Il voto in Senato.',8)]
 with k.connect() as c:
  for i,(s,l,t,x,h) in enumerate(rows):k.save(c,dict(source=s,topic='World',language=l,title=t,detail=x,url='https://example.com/%d'%i,stamp=now-h*H),now)
  # Headlines from the wider index are not offered: they have no text of their own.
  k.save(c,dict(source='BBC News',topic='World',language='en',title='Ukrzzz only in the index',detail='',url='https://example.com/x',stamp=now-H,indexed=True,searchOnly=True),now)
 ask=lambda q,lang='en':k.feed({'suggest':True,'query':q,'lang':lang,'viewer':'v'})
 titles=lambda r:[x['title'] for x in r['items']]
 for q in ('t','tr','tru','trum','trump'):
  r=ask(q);assert any('Trump' in v for v in r['terms']),(q,r['terms'])
 r=ask('trum');assert r['for']=='' and titles(r)==[rows[0][2],rows[1][2]],titles(r)
 r=ask('ukr');assert r['terms'][0]=='Ukraine' and len(r['items'])==3,(r['terms'],titles(r))
 assert not [v for v in titles(ask('ukrz')) if 'Ukrzzz' in v]
 # Typing mistakes: the word that was meant, and its stories.
 for q in ('ukriane','Ukrane','ukraien'):
  r=ask(q);assert r['for']=='Ukraine' and r['items'],(q,r['for'],r['terms'])
 # Without accents, and across languages.
 assert 'României' in ask('romani','ro')['terms'] and ask('ucraina','ro')['items']
 assert len(ask('prison')['items'])==2,'Dutch report of the same escape is found too'
 assert any('escape' in v for v in ask('prison esc')['terms'])
 # Question words are not names.
 assert not [v for w in ('wh','wha','why') for v in ask(w)['terms'] if v.split()[0] in ('What','Why')]
 for q in ('','   ','((','%','_','"','\\'):assert ask(q)=={'terms':[],'items':[],'for':''} or q=='_',q
 assert ask('zzzzqqq')=={'terms':[],'items':[],'for':''}
 r=ask('trump');assert all(not key.startswith('_') for x in r['items'] for key in x) and r['items'][0]['mine']==0
 # Half a word and a word in the reader's own language are found by the full search as well.
 k.archive_search=lambda q,s=None:([],'ok')
 for q in ('krie','gevang','governo'):assert k.feed({'mode':'search','query':q,'lang':'en','viewer':'v'})['items'],q
 # Right after a start nobody waits for the whole list: an answer within two seconds, also when making it is slow.
 whole=k.suggest_build
 def slow(now,most=6000):
  time.sleep(.3 if most<1000 else 3);return whole(now,most)
 k.suggest_build=slow;k.SUGGEST.update(key=None,at=0,rows=[],names={},words={},first={})
 t=time.time();r=ask('trum');assert time.time()-t<2 and r['items'],r
 while k.SUGGEST_LOCK.locked():time.sleep(.05)
 k.suggest_build=lambda *a:(time.sleep(3),whole(*a))[1];k.SUGGEST.update(key=None,at=0,rows=[],names={},words={},first={})
 t=time.time();r=ask('trum');assert time.time()-t<2 and r.get('warming'),r
 while k.SUGGEST_LOCK.locked():time.sleep(.05)
 assert ask('trum')['items']
print('Suggestions for every letter, typing mistakes, accents, other languages and odd input passed')

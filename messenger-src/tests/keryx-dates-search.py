"""News dates and search (Paul2, Dec 20): the date is when the publisher wrote the story, and a search such as
"prison escape belgium" lists every matching story in any language, newest first.
Run: python3 keryx-dates-search.py <unpacked server>/ai"""
import sys,json,time,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time());H=3600
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 with k.connect() as c:
  # 1. A feed that moves pubDate forward after an edit does not make the story look new.
  x=dict(source='VRT NWS',topic='Belgium',language='nl',title='Twee gevangenen ontsnapt uit gevangenis van Haren',detail='Twee gedetineerden zijn ontsnapt.',url='https://www.vrt.be/vrtnws/nl/haren',stamp=now-30*H)
  k.save(c,dict(x),now-29*H)
  k.save(c,dict(x,detail='Twee gedetineerden zijn ontsnapt. De politie zoekt hen.',stamp=now-H),now)
  doc=json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(k.hashlib.sha256(x['url'].encode()).hexdigest()[:20],)).fetchone()[0])
  assert doc['stamp']==now-30*H,'first publication time stays'
  assert c.execute('SELECT stamp FROM stories WHERE id=?',(doc['id'],)).fetchone()[0]==now-30*H
  # 2. The article page's own publish time wins over the feed's.
  p=k.MediaHTML();p.feed('<html><head><meta property="article:published_time" content="%s"></head><body></body></html>'%time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(now-50*H)))
  assert k.page_published(p,{'stamp':now-2*H})==now-50*H
  p=k.MediaHTML();p.feed('<script type="application/ld+json">{"@graph":[{"@type":"NewsArticle","datePublished":"%s"}]}</script>'%time.strftime('%Y-%m-%dT%H:%M:%S+00:00',time.gmtime(now-5*H)))
  assert k.page_published(p,{'stamp':now-H})==now-5*H
  p=k.MediaHTML();p.feed('<meta name="pubdate" content="%s">'%time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(now+5*86400)))
  assert k.page_published(p,{'stamp':now})is None,'a date in the future is ignored'
  later=dict(doc,stamp=now-50*H,_published=True);c.execute('UPDATE stories SET doc=?,stamp=? WHERE id=?',(json.dumps(later),later['stamp'],doc['id']))
  k.save(c,dict(x,detail='Opnieuw bijgewerkt.',stamp=now-10*60),now)
  assert json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(doc['id'],)).fetchone()[0])['stamp']==now-50*H,'a page date is kept'
  # 3. Search: every matching story in any language, newest first; other stories stay out.
  for s in [dict(source='The Brussels Times',topic='Belgium',language='en',title='Inmates escape from Belgian prison in Haren',detail='Two prisoners broke out overnight.',url='https://www.brusselstimes.com/a',stamp=now-3*H),
            dict(source='RTBF',topic='Belgium',language='fr',title='Évasion à la prison de Haren',detail='Deux détenus se sont évadés.',url='https://www.rtbf.be/b',stamp=now-6*H),
            dict(source='BBC News',topic='World',language='en',title='Prison escape in Chile',detail='Inmates escaped in Santiago.',url='https://www.bbc.com/news/c',stamp=now-H),
            dict(source='The Brussels Times',topic='Belgium',language='en',title='Brussels opens new tram line',detail='The line runs to the airport.',url='https://www.brusselstimes.com/d',stamp=now-2*H)]:
   k.save(c,s,now)
  c.commit()
 k.archive_search=lambda q,source=None:([],'none')
 out=k.feed({'mode':'search','query':'prison escape belgium'})
 titles=[x['title'] for x in out['items']]
 assert titles==['Inmates escape from Belgian prison in Haren','Évasion à la prison de Haren','Twee gevangenen ontsnapt uit gevangenis van Haren'],titles
print('Publisher dates kept (feed edits, page dates), search lists all languages newest first')

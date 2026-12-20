"""News Top (Paul2, Dec 20): the most important and relevant stories first, not the most liked.
An event that many publishers report (also in other languages) beats a fresh story only one publisher has;
one story per event, in the reader's own language when there is one. Run: python3 keryx-top.py <unpacked server>/ai"""
import sys,time,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time())
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db';n=[0]
 def add(c,source,language,title,hours,**kw):
  n[0]+=1;x=dict(source=source,topic='World',language=language,title=title,detail=title+'. More details follow in the article.',url='https://example.org/'+str(n[0]),stamp=int(now-hours*3600),**kw)
  k.save(c,x,now);return x
 with k.connect() as c:
  # One big event, four publishers, three languages, a few hours old
  add(c,'VRT NWS','nl','Twee gedetineerden ontsnapt uit gevangenis van Haren',3)
  add(c,'RTBF','fr','Évasion à la prison de Haren : deux détenus en fuite',2.5)
  add(c,'The Brussels Times','en','Two inmates escape from Haren prison overnight',2)
  add(c,'BRUZZ','nl','Ontsnapping uit gevangenis Haren: politie zoekt twee gedetineerden',1.5,image='https://example.org/a.jpg')
  # It only shares a place name with the event: not the same story
  add(c,'BBC News','en','Haren football club wins the regional cup',1)
  # Three publishers on a central bank decision, almost a day old
  add(c,'Reuters','en','Federal Reserve cuts interest rates by a quarter point',20)
  add(c,'BBC News','en','US Federal Reserve cuts interest rates again',19)
  add(c,'The Guardian','en','Federal Reserve cuts rates as inflation cools',18)
  # Fresh stories that only one publisher has
  for i,t in enumerate(['Local bakery wins national bread award','Museum opens new wing for modern art','City council debates new bike lanes','Zoo welcomes baby giraffe','Startup launches recycling app']):
   add(c,['DW','France 24','Sky News','ANSA','Digi24'][i],'en',t,.2+i*.1)
 def top(lang):return k.feed({'mode':'top','lang':lang})['items']
 nl,fr=top('nl'),top('fr')
 titles=[x['title'] for x in nl]
 print('\n'.join(titles))
 assert 'Haren' in titles[0] and nl[0]['language']=='nl',titles[0]
 assert fr[0]['source']=='RTBF',fr[0]['title']
 assert sum('Haren' in t and 'football' not in t for t in titles)==1,'one story per event'
 assert any('football' in t for t in titles),'a story sharing only a name stays separate'
 fed=[i for i,t in enumerate(titles) if 'Federal Reserve' in t]
 assert len(fed)==1 and fed[0]<titles.index('Zoo welcomes baby giraffe'),'a widely reported event beats fresh single stories'
 # Latest is unchanged: newest first
 latest=[x['title'] for x in k.feed({'mode':'latest','lang':'en'})['items']]
 assert latest[0]=='Local bakery wins national bread award',latest[0]
print('keryx-top: ok')

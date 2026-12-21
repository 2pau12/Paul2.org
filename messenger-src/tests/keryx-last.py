"""News feed: "last" is the time of the newest fetch (a number), in every tab. The For you tab used to send a whole
story there, and the app printed "Updated · Invalid Date" under the list. Run: python3 keryx-last.py <unpacked server>/ai"""
import sys,time,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time())
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 with k.connect() as c:
  for i,(s,t) in enumerate([('BBC News','Storm leaves thousands without power'),('DW','Museum opens new wing for modern art'),('Sky News','City council debates new bike lanes'),('ANSA','Zoo welcomes baby giraffe')]):
   k.save(c,dict(source=s,topic='World',language='en',title=t,detail=t+'. More details follow in the article.',url='https://example.org/'+str(i),stamp=now-600*(i+1)),now)
  c.execute("INSERT OR REPLACE INTO meta(k,v) VALUES('fetched',?)",(now,))
 for mode in ['personal','latest','top','today','following']:
  r=k.feed({'mode':mode,'lang':'en','viewer':'u1'})
  assert r['items'] or mode in ('following','today'),mode
  assert r['last'] is None or isinstance(r['last'],(int,float)),(mode,type(r['last']))
 assert isinstance(k.feed({'mode':'personal','lang':'en','viewer':'u1'})['last'],(int,float))
print('feed "last" is a time in every tab')

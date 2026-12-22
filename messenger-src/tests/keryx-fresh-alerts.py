"""News that pulls you back (Paul2, Dec 21):
1. "fresh": the feed can list or count only the stories that arrived after a moment (the "new stories" pill and
   the menu badge), by when they reached Paul2, not by the publisher's date.
2. Big-story alerts: one alert for an event many publishers report, at most three a day, three hours apart,
   never at night, never twice for the same event.
Run: python3 keryx-fresh-alerts.py <unpacked server>/ai"""
import sys,time,tempfile,datetime
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
from zoneinfo import ZoneInfo
# A fixed Brussels noon keeps the night rule out of the way.
noon=int(datetime.datetime(2026,12,21,12,0,tzinfo=ZoneInfo('Europe/Brussels')).timestamp())
real=time.time;k.time.time=lambda:noon
now=noon
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db';n=[0]
 def add(c,source,title,hours,at=None,topic='World',language='en',**kw):
  n[0]+=1;x=dict(source=source,topic=topic,language=language,title=title,detail=title+'. More details follow in the article.',url='https://example.org/'+str(n[0]),stamp=int(now-hours*3600),**kw)
  k.save(c,x,at or now);return x
 with k.connect() as c:
  # Arrived two hours ago
  old=[add(c,'DW','Museum opens new wing for modern art',5,at=now-7200),add(c,'ANSA','Zoo welcomes baby giraffe',4,at=now-7200,topic='Science')]
  # Arrived just now, although the publisher dated one of them six hours back
  new=[add(c,'Sky News','City council debates new bike lanes',6),add(c,'France 24','Startup launches recycling app',.2,topic='Science'),add(c,'BBC News','Local bakery wins national bread award',.1)]
 seen=now-3600
 count=lambda **kw:k.feed(dict({'mode':'personal','lang':'en','fresh':seen,'count':True},**kw))
 assert count()=={'count':3},count()
 assert count(topics=['Science'])=={'count':1},'the reader\'s subjects count'
 assert count(mode='following',publishers=['BBC News','DW'])=={'count':1},'only followed publishers in Following'
 assert count(fresh=now)=={'count':0}
 assert 'items' not in count()
 fresh=k.feed({'mode':'personal','lang':'en','fresh':seen})
 assert {x['title'] for x in fresh['items']}=={x['title'] for x in new},[x['title'] for x in fresh['items']]
 assert all('_first' not in x for x in fresh['items']),'internal fields stay inside'
 normal=k.feed({'mode':'personal','lang':'en'})
 assert len(normal['items'])==5 and 'count' not in normal and normal['now']==now,'the feed says when it was made, for the next "what is new" question'
 assert k.feed({'mode':'personal','lang':'en','fresh':'x','count':True}).get('items') is not None,'a bad value is ignored'
 # A story that is fetched again keeps the moment it first arrived
 with k.connect() as c:
  again=dict(old[0]);again['detail']='Changed text. More details follow in the article.';k.save(c,again,now)
 assert count()=={'count':3},'an edited old story is not new'

 # ---- big-story alerts ----
 assert k.big_story(now) is None,'nothing big yet'
 with k.connect() as c:
  for i,(s,t,l) in enumerate([('VRT NWS','Twee gedetineerden ontsnapt uit gevangenis van Haren','nl'),('RTBF','Évasion à la prison de Haren : deux détenus en fuite','fr'),
    ('The Brussels Times','Two inmates escape from Haren prison overnight','en'),('BRUZZ','Ontsnapping uit gevangenis Haren: politie zoekt twee gedetineerden','nl'),
    ('BBC News','Two inmates escape from Haren prison in Brussels','en')]):
   add(c,s,t,1+i*.2,language=l,image=('http://' if s=='RTBF' else 'https://')+'img.example/'+s.split()[0].lower()+'.jpg')
  # Four publishers only: not big enough
  for i,s in enumerate(['Reuters','The Guardian','NBC News','CBC News']):add(c,s,'Federal Reserve cuts interest rates by a quarter point again',2+i*.1)
 k.TOP_CACHE.clear()
 night=int(datetime.datetime(2026,12,21,23,30,tzinfo=ZoneInfo('Europe/Brussels')).timestamp())
 # (the stories are "from the future" at 23:30 the day before, so only the night rule is tested there)
 assert k.big_story(night) is None,'no alerts at night'
 k.TOP_CACHE.clear()
 a=k.big_story(now)
 assert a and 'Haren' in a['title'] and a['publishers']==5 and len(a['id'])==20,a
 # Each language gets a report written in that language when there is one; nothing is invented for the others
 assert set(a['titles'])=={'nl','fr','en'},a['titles']
 assert a['titles']['fr']['source']=='RTBF' and 'Évasion' in a['titles']['fr']['title'] and a['titles']['nl']['source'] in ('VRT NWS','BRUZZ')
 # The iPhone and iPad app shows the picture of that same report, never one of another publisher, and only over https
 assert all(x['image']=='https://img.example/'+x['source'].split()[0].lower()+'.jpg' for x in [a,a['titles']['nl'],a['titles']['en']]) and a['titles']['fr']['image']=='',a
 # A finished translation of the lead story is used for a language nobody reported in
 lead=next(x for x in k.feed({'ids':[a['id']],'lang':'de'})['items'])
 src,fields,rev=k.translation_fields(lead)
 with k.connect() as c:
  c.execute('INSERT OR REPLACE INTO translations VALUES(?,?,?,?)',(a['id'],'de',rev,k.json.dumps({'from':src,'lang':'de','translated':{kk:'Zwei Häftlinge aus dem Gefängnis Haren entkommen' if kk=='title' else v for kk,v in fields.items()}})))
  c.execute('DELETE FROM alerts');c.commit()
 k.TOP_CACHE.clear();a=k.big_story(now)
 assert a['titles'].get('de',{}).get('title','').startswith('Zwei Häftlinge'),a['titles']
 # The feed says how many publishers report the same event, and can list all of their reports
 page=k.feed({'mode':'top','lang':'en'})['items']
 haren=next(x for x in page if 'Haren' in x['title']);assert haren['coverage']==5,haren
 assert sum('Haren' in x['title'] for x in page)==1,'one post per event in Top'
 fed=next(x for x in page if 'Federal Reserve' in x['title']);assert fed['coverage']==4
 assert 'coverage' not in next(x for x in k.feed({'mode':'latest','lang':'en'})['items'] if 'bakery' in x['title'])
 same=k.feed({'event':haren['id'],'lang':'en'})['items']
 assert len(same)==5 and all('Haren' in x['title'] for x in same) and [x['stamp'] for x in same]==sorted((x['stamp'] for x in same),reverse=True),[x['title'] for x in same]
 alone=k.feed({'event':new[2]['url'] and k.hashlib.sha256(new[2]['url'].encode()).hexdigest()[:20],'lang':'en'})['items']
 assert len(alone)==1 and 'bakery' in alone[0]['title']
 assert k.feed({'event':'x'*20,'mode':'personal','lang':'en'})['items'],'a bad event id is ignored'
 k.TOP_CACHE.clear()
 assert k.big_story(now+600) is None,'never twice for the same event, and not within three hours'
 # A second big event an hour later still waits for the three-hour gap
 with k.connect() as c:
  for i,s in enumerate(['DW','France 24','Sky News','ANSA','Digi24','NOS']):add(c,s,'Strong earthquake strikes northern Japan, tsunami warning issued',.1,at=now+3600)
 k.TOP_CACHE.clear();assert k.big_story(now+3600) is None,'three hours apart'
 k.TOP_CACHE.clear();b=k.big_story(now+3*3600+120)
 assert b and 'earthquake' in b['title'],b
 # Old events are not announced late
 with k.connect() as c:
  c.execute('DELETE FROM alerts');c.commit()
 k.TOP_CACHE.clear();late=k.big_story(now+9*3600)
 assert late is None or 'Haren' not in late['title'],'an event whose newest report is over four hours old is not announced'
 # The feed route answers the alert question
 with k.connect() as c:c.execute('DELETE FROM alerts');c.commit()
 k.TOP_CACHE.clear();assert set(k.feed({'alert':True}))=={'alert'}
 # Daily limit
 with k.connect() as c:
  c.execute('DELETE FROM alerts');c.executemany('INSERT INTO alerts VALUES(?,?)',[('sent:'+str(i)*20,now-(4+i*4)*3600) for i in range(3)]);c.commit()
 k.TOP_CACHE.clear();assert k.big_story(now) is None,'at most three a day'
k.time.time=real
print('New-story counts by arrival time, subjects and followed publishers; big-story alerts with night, gap, daily limit and no repeats passed')

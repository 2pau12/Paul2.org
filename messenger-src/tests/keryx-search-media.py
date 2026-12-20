"""Regression coverage for feed ingestion, multilingual search and archive results."""
import sys,tempfile,json,time,datetime as dt,threading,os
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time())
xml=f"""<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><language>nl</language><item><title>Gevangene ontsnapt uit gevangenis</title><link>https://www.vrt.be/vrtnws/test-story</link><pubDate>{dt.datetime.fromtimestamp(now,dt.timezone.utc).isoformat()}</pubDate><description>De politie onderzoekt een ontsnapping uit een Belgische gevangenis. Er is een onderzoek ingesteld en lokale autoriteiten hebben een verklaring gepubliceerd. Het nieuwsbericht geeft aanvullende informatie over het onderzoek en de omstandigheden van de ontsnapping.</description><media:group><media:content url="https://www.vrt.be/vrtnws/test.jpg" type="image/jpeg" width="640"/><media:content url="https://evil.example/x.mp4" type="video/mp4"/></media:group></item></channel></rss>""".encode()
story=next(k.rss(xml,'VRT NWS','World','vrt.be'))
assert story['hasMore'] and story['mediaAvailable'] and not story['image'] and not story['video']
assert len(story['detail'].split())==22 and len(story['_evidence'].split())>22
os.environ['KERYX_LICENSED_MEDIA']='VRT NWS'
licensed=next(k.rss(xml,'VRT NWS','World','vrt.be'))
assert licensed['image'].endswith('test.jpg') and not licensed['video']
del os.environ['KERYX_LICENSED_MEDIA']
os.environ['KERYX_LICENSED_TEXT']='VRT NWS'
licensed_text=next(k.rss(xml,'VRT NWS','World','vrt.be'))
assert licensed_text['detail']==licensed_text['_evidence'] and not licensed_text['sourceTruncated']
del os.environ['KERYX_LICENSED_TEXT']
assert k.INTERNATIONAL['The Moscow Times'][0]=='RU' and 'Netherlands' in k.ABOUT['The Moscow Times']
assert k.search_terms('prison breakout Belgium')=='prison escape belgium'
assert 'prison escape' in k.search_terms('gevangenen ontsnapt')
# Original page metadata fallback: extensionless NASA image and a directly
# playable video. Never use the article thumbnail if it is a placeholder or untrusted.
source_read=k.read
sample=dict(source='NASA',url='https://www.nasa.gov/test-article',title='Official release',image='',video='')
k.read=lambda u,timeout=12: b'<meta property="og:image" content="https://images-assets.nasa.gov/image/sample"><meta property="og:video" content="https://www.nasa.gov/test.mp4">'
k.page_media(sample,'nasa.gov')
assert sample['image']=='https://images-assets.nasa.gov/image/sample' and sample['video'].endswith('test.mp4') and sample['mediaCredit']=='NASA'
blocked=dict(source='NASA',url='https://www.nasa.gov/test-article',image='',video='')
k.read=lambda *a,**kw:b'<meta property="og:image" content="https://evil.example/shot.jpg"><meta property="twitter:image" content="https://www.nasa.gov/default-image.jpg">'
k.page_media(blocked,'nasa.gov')
assert not blocked['image']
k.read=source_read
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 with k.connect() as c:k.save(c,story,now)
 assert not k.feed({'mode':'latest','visual':True})['items']
 with k.connect() as c:k.save(c,dict(licensed,url='https://www.vrt.be/vrtnws/test-story-licensed'),now)
 assert len(k.feed({'mode':'latest','visual':True})['items'])==1
 with k.connect() as c:c.execute('DELETE FROM stories WHERE id!=?',(story['id'],))
 original=k.read
 def read(url,timeout=12):
  assert url.startswith('https://api.gdeltproject.org/api/v2/doc/doc?')
  seen=dt.datetime.fromtimestamp(now-5*86400,dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
  return json.dumps({'articles':[{'url':'https://www.reuters.com/world/test-indexed','title':'Example archive result','seendate':seen,'language':'English'},{'url':'https://untrusted.example/test','title':'Untrusted','seendate':seen,'language':'English'}]}).encode()
 k.read=read
 found=k.feed({'mode':'search','query':'Prison breakout Belgium'})
 assert found['archive']=='ok',found
 assert len(found['items'])==2,found
 assert all(not any(key.startswith('_') for key in x) for x in found['items'])
 archived=next(x for x in found['items'] if x.get('indexed'))
 assert archived['source']=='Reuters' and not archived['detail']
 assert not any(x.get('indexed') for x in k.feed({'mode':'latest'})['items'])
 assert k.feed({'ids':[archived['id']],'mode':'saved'})['items'][0]['id']==archived['id']
 assert k.feed({'mode':'search','query':'Prison breakout Belgium','offset':1})['items']
 def model(body,*args):
  data=json.loads(body['messages'][1]['content'])
  assert len(data['detail'].split())>22
  assert 'Answer in' in body['messages'][0]['content']
  return {'text':'The police are investigating the escape.'}
 assert k.ask({'story':story['id'],'q':'What happened?','lang':'en'},model,threading.Semaphore(1),'mock','medium')['text']
 k.read=original
print('Nested RSS media, publisher country, six-language aliases, safe archive results, privacy and source excerpt passed')

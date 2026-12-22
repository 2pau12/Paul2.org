"""Regression coverage for feed ingestion, multilingual search and archive results."""
import sys,tempfile,json,time,datetime as dt,threading,os
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
k.ai_allowed=lambda source:True   # publishers that say no to AI: keryx-no-ai.py
now=int(time.time())
xml=f"""<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><language>nl</language><item><title>Gevangene ontsnapt uit gevangenis</title><link>https://www.vrt.be/vrtnws/test-story</link><pubDate>{dt.datetime.fromtimestamp(now,dt.timezone.utc).isoformat()}</pubDate><description>De politie onderzoekt een ontsnapping uit een Belgische gevangenis. Er is een onderzoek ingesteld en lokale autoriteiten hebben een verklaring gepubliceerd. Het nieuwsbericht geeft aanvullende informatie over het onderzoek en de omstandigheden van de ontsnapping.</description><media:group><media:content url="https://www.vrt.be/vrtnws/test.jpg" type="image/jpeg" width="640"/><media:content url="https://evil.example/x.mp4" type="video/mp4"/></media:group></item></channel></rss>""".encode()
story=next(k.rss(xml,'VRT NWS','World','vrt.be'))
# Paul2 (2026-12-20): the publisher's own feed picture is shown in the post, credited.
assert story['mediaAvailable'] and story['image'].endswith('test.jpg') and not story['video'] and story['mediaCredit']
# Paul2 (2026-12-21): never a half sentence. A short description (35 words) is shown whole; a longer one is quoted
# up to its first whole sentences (about 40 words) without "…", and Thaleon's summary takes over from there.
assert story['detail']==story['_evidence'] and not story['hasMore'] and not story['detail'].endswith('…')
longer=xml.replace('de omstandigheden van de ontsnapping.</description>'.encode(),'de omstandigheden van de ontsnapping. De gevangene werd later op de dag in Antwerpen gezien. Agenten vragen getuigen om zich te melden bij de lokale politie. Het parket geeft vrijdag meer uitleg.</description>'.encode())
cut=next(k.rss(longer,'VRT NWS','World','vrt.be'))
assert cut['hasMore'] and cut['sourceTruncated'] and cut['detail'].endswith('ontsnapping.') and len(cut['detail'].split())<=40 and '…' not in cut['detail']
assert k.whole_sentences('De politie onderzoekt de zaak. De verdachte werd gisteren in…')=='De politie onderzoekt de zaak.'
assert k.whole_sentences('Der Sturm kam am 3. Dezember. Tausende Haushalte waren ohne…')=='Der Sturm kam am 3. Dezember.'
assert k.whole_sentences('The U.S. envoy met Dr. Smith on Monday. Talks on trade and [+812 chars]')=='The U.S. envoy met Dr. Smith on Monday.'
assert k.whole_sentences('Only a partial sentence…')=='' and k.whole_sentences('A subtitle without a full stop')=='A subtitle without a full stop'
assert k.first_sentences(' '.join(['Word']*60)+'. Second sentence.')==''
# A publisher that asks us to stop is switched off by name.
os.environ['KERYX_NO_MEDIA']='DW|VRT NWS'
optout=next(k.rss(xml,'VRT NWS','World','vrt.be'))
assert not optout['image'] and not optout['video'] and optout['mediaAvailable']
del os.environ['KERYX_NO_MEDIA']
licensed=story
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
k.read=lambda *a,**kw:b'<meta property="og:image" content="http://insecure.example/shot.jpg"><meta property="twitter:image" content="https://www.nasa.gov/default-image.jpg">'
k.page_media(blocked,'nasa.gov')
assert not blocked['image']
for bad in ('https://127.0.0.1/a.jpg','https://localhost/a.jpg','https://user:pw@cdn.example/a.jpg','https://cdn.example:8443/a.jpg','https://intranet.local/a.jpg'):
 assert not k.media_safe(bad,'NASA','nasa.gov'),bad
assert k.media_safe('https://i.guim.co.uk/img/media/abc/master/1000.jpg','The Guardian','theguardian.com')
# A blurry feed thumbnail is replaced by the page's sharp share picture.
small=dict(source='BBC News',url='https://www.bbc.com/news/articles/x',title='Storm',image='https://ichef.bbci.co.uk/ace/standard/240/a.jpg',video='',_lowres=True)
k.read=lambda *a,**kw:b'<meta property="og:image" content="https://ichef.bbci.co.uk/news/1024/branded_news/a.jpg">'
k.page_media(small,'bbc.com')
assert small['image'].endswith('/1024/branded_news/a.jpg') and '_lowres' not in small
# Free article paragraphs become summary evidence; a paywalled page's do not.
body=''.join('<p>Paragraph %d tells readers what the officials in the city decided about the new rules for the bridge.</p>'%i for i in range(8))
art=dict(source='BBC News',url='https://www.bbc.com/news/articles/y',title='Bridge rules',image='',video='',detail='Short teaser.',_evidence='Short teaser.')
k.read=lambda *a,**kw:('<html><body><nav><p>Home News Sport Weather and more links for the menu</p></nav><article><h1>Bridge rules</h1>'+body+'<aside><p>Related: an unrelated story about something else entirely here</p></aside></article></body></html>').encode()
k.page_media(art,'bbc.com')
assert 'Paragraph 7' in art['_pageEvidence'] and 'menu' not in art['_pageEvidence'] and 'unrelated' not in art['_pageEvidence']
locked=dict(art,_pageEvidence='')
locked.pop('_pageEvidence')
k.read=lambda *a,**kw:('<script type="application/ld+json">{"@type":"NewsArticle","headline":"Other","isAccessibleForFree":false}</script><article>'+body+'</article>').encode()
k.page_media(locked,'bbc.com')
assert 'Paragraph' not in locked.get('_pageEvidence','')
k.read=source_read
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 plain=dict(story,image='')
 with k.connect() as c:k.save(c,plain,now)
 story['id']=plain['id']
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
  # The question prompt, which also covers "explain it simpler" and "what does this word mean" (no fixed buttons).
  assert all(w in body['messages'][0]['content'] for w in ('Answer the reader','more simply','what a word'))
  return {'text':'The police are investigating the escape.'}
 assert k.ask({'story':story['id'],'q':'What happened?','lang':'en'},model,threading.Semaphore(1),'mock','medium')['text']
 k.read=original
print('Nested RSS media, publisher country, six-language aliases, safe archive results, privacy and source excerpt passed')

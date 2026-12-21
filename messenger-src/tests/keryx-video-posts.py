"""Videos in News: publishers' own channels as posts, their own players and files in article pages (Paul2, Dec 21)."""
import sys,tempfile,json
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=k.stamp('2026-12-21T21:00:00Z')
assert len(set(k.VIDEO_CHANNELS.values()))==len(k.VIDEO_CHANNELS) and all(len(v)==24 and v.startswith('UC') for v in k.VIDEO_CHANNELS.values())
assert set(k.VIDEO_CHANNELS)<=set(k.ABOUT)
# Real titles and descriptions of Dec 21.
for raw,want in {
 'Hezbollah defies disarmament pressure after deadly Beirut shooting | DW News':'Hezbollah defies disarmament pressure after deadly Beirut shooting',
 'Prisoners escape by tying bedsheets together | ABC NEWS':'Prisoners escape by tying bedsheets together',
 'Liban : Emmanuel Macron va fêter Noël avec des soldats de la Finul • FRANCE 24':'Liban : Emmanuel Macron va fêter Noël avec des soldats de la Finul',
 'Gigantische golven in Portugal. #vrtnws #portugal #nazare #surf':'Gigantische golven in Portugal.',
 'Belgique : le pouvoir d\'achat recule - RTBF':'Belgique : le pouvoir d\'achat recule',
 'Zulke beelden van Amsterdam mocht je lang niet maken':'Zulke beelden van Amsterdam mocht je lang niet maken'}.items():assert k.clip_title(raw)==want,k.clip_title(raw)
skip=["LIVE: Protesters rally against ICE at San Francisco airport",'EN VIVO | SpaceX lanza el decimosexto vuelo de la Starship',"REPLAY : le discours d'Emmanuel Macron au Liban",'Full Episode: TODAY Show - Dec. 21','🟣 Știrile Digi24  de la ora 17  -  21 decembrie 2026','tagesschau 20:00 Uhr, 21.12.2026','Was Russia behind a deadly explosion in Serbia? | Global News Podcast','Morning News NOW Full Episode – Dec. 21']
for t in skip:assert k.clip_story('Reuters',k.Clip(k.video_title(t),now-60,'ABCDEFGHIJK',k.clip_title(t)),now) is None,t
assert k.clip_story('Reuters',k.Clip('x',now-60,'ABCDEFGHIJK','Why people in Okinawa live longer'),now)
vrt='''Vrijdagavond werd Bpost getroffen door een cyberaanval, waardoor er het hele weekend lang bestellingen in de problemen zijn gekomen. Maar er is beterschap op komst. #vrtnwsjournaal #vrtnws

Meer van onze video's zien? Abonneer je hier: https://www.youtube.com/vrtnws

Jullie hebben allemaal het recht om jullie mening te geven, maar heb respect voor elkaar.'''
assert k.clip_text(vrt).endswith('beterschap op komst.') and 'Abonneer' not in k.clip_text(vrt)
assert k.clip_text("Meer van onze video's zien? Abonneer je hier: https://www.youtube.com/vrtnws\n\nBusreizen zijn populair. #vrtnws")=='Busreizen zijn populair.'
# Same news, not just the same subject.
assert k.same_headline('Egyptian music legend Mohamed Mounir dies at 72','Egyptian music legend Mohamed Mounir dead at 72')
assert not k.same_headline('Russia and Ukraine exchange strikes before holiday truce','Ukraine strikes key Crimean bridge again')
assert not k.same_headline('Trump visits Lebanon','Trump visits Lebanon')# too short to be sure
# Addresses: only a publisher's player, only real YouTube addresses.
bright='https://players.brightcove.net/665003303001/6tKQRAx7lu_default/index.html?videoId=6410005397112'
assert k.player_url(bright)==bright and k.player_url('https://embed.france24.com/fr/video/E7F74CCE-6B94-4EBC-94DE-C06B48169721')
for bad in (bright+'&x=1',bright.replace('https','http'),'https://players.brightcove.net.evil.example/1/a/index.html?videoId=1',bright+'\n',None):assert not k.player_url(bad),bad
assert k.youtube_watch_id('https://www.youtube.com/watch?v=mx7QT970MkE')=='mx7QT970MkE' and k.youtube_watch_id('https://youtu.be/mx7QT970MkE')=='mx7QT970MkE'
for bad in ('http://www.youtube.com/watch?v=mx7QT970MkE','https://youtube.com.evil.example/watch?v=mx7QT970MkE','https://www.youtube.com/watch?v=short','https://www.youtube.com/@france24'):assert not k.youtube_watch_id(bad),bad
def story(source,title,url,**kw):return dict(dict(source=source,title=title,url=url,stamp=now-3600,topic='World',detail='Text.',language='en',image='https://img.example.com/a.jpg',video=''),**kw)
def page(ld):
 body=('<script type="application/ld+json">'+json.dumps(ld)+'</script>').encode();k.read=lambda *a,**kw:body
real_read=k.read
# Al Jazeera: Brightcove player. France 24: YouTube address as contentUrl. Digi24: MP4 on its own video CDN.
page({'@type':'VideoObject','name':'Egyptian music legend Mohamed Mounir dies at 72','embedUrl':bright})
x=story('Al Jazeera','Egyptian music legend Mohamed Mounir dies at 72','https://www.aljazeera.com/video/newsfeed/2026/12/21/egyptian');assert k.page_media(x,'aljazeera.com') and x['embedUrl']==bright and k.has_video(x)
x=story('Al Jazeera','Another subject entirely in the news today','https://www.aljazeera.com/news/2026/12/21/other');k.page_media(x,'aljazeera.com');assert not k.has_video(x)
f24='Au Liban, Emmanuel Macron fête Noël avec les Casques bleus'
page({'@type':'NewsArticle','headline':f24,'video':{'@type':'VideoObject','name':f24,'contentUrl':'https://www.youtube.com/watch?v=mx7QT970MkE','embedUrl':'https://embed.france24.com/fr/video/E7F74CCE-6B94-4EBC-94DE-C06B48169721'}})
x=story('France 24',f24,'https://www.france24.com/fr/x');k.page_media(x,'france24.com');assert x['embedVideoId']=='mx7QT970MkE' and not x.get('embedUrl')
mp4='https://v3.iw.ro/video/v/abc==.mp4'
page({'@type':'VideoObject','name':'Guvernul a aprobat bugetul pe 2027','contentUrl':mp4})
x=story('Digi24','Guvernul a aprobat bugetul pe 2027','https://www.digi24.ro/stiri/a');k.page_media(x,'digi24.ro');assert x['video']==mp4
# A <video> tag from an unknown host is not the publisher's declared video.
k.read=lambda *a,**kw:b'<video src="https://ads.example.net/promo.mp4"></video>'
x=story('Digi24','Guvernul a aprobat bugetul pe 2027','https://www.digi24.ro/stiri/a');k.page_media(x,'digi24.ro');assert not x['video']
# A whole cycle.
def entry(cid,ident,title,when,text='',short=False):
 return f'<entry><yt:videoId>{ident}</yt:videoId><yt:channelId>{cid}</yt:channelId><title>{title}</title><link rel="alternate" href="https://www.youtube.com/{"shorts/"+ident if short else "watch?v="+ident}"/><published>{when}</published><media:group><media:description>{text}</media:description></media:group></entry>'
ansa,dw=k.VIDEO_CHANNELS['ANSA'],k.VIDEO_CHANNELS['DW']
link='https://www.ansa.it/vaticano/notizie/2026/12/21/il-papa-alla-curia-irrinunciabile-piu-decisione-contro-agli-abusi_0380.html'
feeds={ansa:entry(ansa,'ANSAclip001','Papa Leone XIV alla Curia: “Affrontiamo il grave problema”','2026-12-21T14:51:00Z',link)+entry(ansa,'ANSAclip002','Statua di Gesù crocifisso vandalizzata a Bari #ansa #news','2026-12-21T12:51:00Z','',True),
 dw:entry(dw,'DWclip00001','Iranian women win long fight for motorcycle licenses | DW News','2026-12-21T17:16:00Z','Women in Iran can now get a motorcycle license. The change follows years of protest.')+entry(dw,'DWclip00002','LIVE: Press conference in Berlin | DW News','2026-12-21T17:20:00Z')}
fetched=[]
def fake(url,timeout=12):
 fetched.append(url)
 if 'feeds/videos.xml' in url:return ('<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">'+feeds.get(url.split('=')[-1],'')+'</feed>').encode()
 return b'<html></html>'
k.read=fake;old_time=k.time.time;k.time.time=lambda:now
try:
 with tempfile.TemporaryDirectory() as tmp:
  k.DB=Path(tmp)/'news.db'
  with k.connect() as c:
   k.save(c,story('ANSA','Il Papa alla Curia, irrinunciabile più decisione contro gli abusi',link,language='it'),now)
   k.save(c,story('DW','A picture story that nobody has looked at yet','https://www.dw.com/en/a/a-1'),now)
   c.commit();k.enrich_media(c,now)
  assert 'https://www.dw.com/en/a/a-1' in fetched# every new article page is looked at once, also when it already has a picture
  rows={x['title']:x for x in k.feed({'mode':'latest'})['items']}
  assert len(rows)==4,list(rows)
  assert rows['Il Papa alla Curia, irrinunciabile più decisione contro gli abusi']['embedVideoId']=='ANSAclip001'
  clip=rows['Iranian women win long fight for motorcycle licenses'];assert clip['source']=='DW' and clip['embedVideoId']=='DWclip00001' and clip['detail'].startswith('Women in Iran') and clip['url'].endswith('watch?v=DWclip00001')
  assert rows['Statua di Gesù crocifisso vandalizzata a Bari']['videoShort'] is True and rows['Statua di Gesù crocifisso vandalizzata a Bari']['language']=='it'
  # The next cycle changes nothing (no new version, so translations stay valid).
  with k.connect() as c:
   before=c.execute('SELECT id,updated FROM stories ORDER BY id').fetchall();k.enrich_media(c,now+1200)
   docs=[json.loads(d) for d, in c.execute('SELECT doc FROM stories')];assert before==c.execute('SELECT id,updated FROM stories ORDER BY id').fetchall()
  # The article comes in later than its video: the article gets it, the separate post leaves the feed.
  with k.connect() as c:
   k.save(c,story('DW','Iranian women win long fight for motorcycle licenses','https://www.dw.com/en/b/a-2'),now);c.commit();k.enrich_media(c,now+2400);k.enrich_media(c,now+3600)
  same=[x for x in k.feed({'mode':'latest'})['items'] if x.get('embedVideoId')=='DWclip00001'];assert len(same)==1 and same[0]['url'].startswith('https://www.dw.com')
  assert k.feed({'mode':'saved','ids':[clip['id']]})['items'][0]['id']==clip['id']
  # A publisher that opted out gets no videos.
  k.os.environ['KERYX_NO_MEDIA']='DW';assert k.clip_story('DW',k.Clip('a',now-60,'DWclip00003','Four words in here'),now) is None;del k.os.environ['KERYX_NO_MEDIA']
finally:k.read=real_read;k.time.time=old_time
print('Channel clips as posts, article matching, publisher players, CDN files, no duplicates and stable versions passed')

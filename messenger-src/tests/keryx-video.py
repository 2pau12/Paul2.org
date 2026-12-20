"""Publisher video discovery: no unrelated clips, private streams or unlicensed copies."""
import sys,tempfile,json,time,datetime as dt
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=k.stamp('2026-12-20T10:00:00Z')
def story(**kw):
 return dict(dict(source='Al Jazeera',title='5.7 magnitude earthquake hits eastern Turkiye',url='https://www.aljazeera.com/video/newsfeed/example',stamp=now,topic='World',detail='Surveillance footage from a restaurant.',language='en',image='',video=''),**kw)
x=story();assert k.verified_backfill(x) and x['embedVideoId']=='9VP9LVPAw5s'
assert not k.verified_backfill(story(source='DW')) and not k.verified_backfill(story(stamp=now-20*86400))
assert not k.verified_backfill(story(title='Unrelated earthquake report'))
assert k.youtube_embed_id('https://www.youtube.com/embed/9VP9LVPAw5s?autoplay=1')=='9VP9LVPAw5s'
for bad in ('http://www.youtube.com/embed/9VP9LVPAw5s','https://youtube.com.evil.example/embed/9VP9LVPAw5s','https://user@youtube.com/embed/9VP9LVPAw5s','https://www.youtube.com/watch?v=9VP9LVPAw5s','https://www.youtube.com/embed/../../private','https://www.youtube.com/embed/9VP9LVPAw5s/extra'):
 assert not k.youtube_embed_id(bad),bad
original_read=k.read
channel=k.VIDEO_CHANNELS['Al Jazeera']
clip='ABCDEFGHIJK';other='otherId1234'
xml=f'''<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<entry><yt:channelId>{channel}</yt:channelId><yt:videoId>{clip}</yt:videoId><title>New science discovery | AJ #shorts</title><published>2026-12-20T08:00:00Z</published></entry>
<entry><yt:channelId>not-the-official-channel</yt:channelId><yt:videoId>{other}</yt:videoId><title>New science discovery</title><published>2026-12-20T08:00:00Z</published></entry></feed>'''.encode()
k.read=lambda url,timeout=12:xml
videos=k.channel_videos('Al Jazeera');assert len(videos)==1
fresh=story(title='New science discovery');assert k.match_channel_video(fresh,videos) and fresh['embedVideoId']==clip
assert not k.match_channel_video(story(title='New science discovery explained'),videos)
assert not k.match_channel_video(story(title='New science discovery',stamp=now-8*86400),videos)
assert not k.match_channel_video(story(title='New science discovery'),videos+[(videos[0][0],videos[0][1],other)])
# A video object belonging to the original article is safe to embed through its public player.
metadata={'@context':'https://schema.org','@graph':[{'@type':'NewsArticle','headline':'New science discovery','video':{'@type':'VideoObject','embedUrl':f'https://www.youtube.com/embed/{clip}', 'thumbnailUrl':'https://www.aljazeera.com/test.jpg'}},{'@type':'VideoObject','name':'Unrelated recommended clip','embedUrl':f'https://www.youtube.com/embed/{other}'}]}
k.read=lambda *a,**kw:('<script type="application/ld+json">'+json.dumps(metadata)+'</script>').encode()
x=story(title='New science discovery');assert k.page_media(x,'aljazeera.com')
assert x['embedVideoId']==clip and not x['video']
# The MP4 and picture the publisher declares for sharing play inside the post (Paul2, 2026-12-20).
k.read=lambda *a,**kw:b'<meta property="og:video" content="https://www.aljazeera.com/clip.mp4"><meta property="og:image" content="https://www.aljazeera.com/article.jpg">'
x=story(title='Different story');assert k.page_media(x,'aljazeera.com');assert x['videoAtSource'] and x['mediaAvailable'] and not x.get('embedVideoId') and x['image'].endswith('article.jpg') and x['video'].endswith('clip.mp4')
# Exact old post is backfilled without waiting for a full RSS refresh.
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 with k.connect() as c:k.save(c,story(),now)
 old_time=k.time.time;k.time.time=lambda:now
 try:
  rows=k.feed({'mode':'latest','visual':True})['items'];assert rows[0]['embedVideoId']=='9VP9LVPAw5s'
  k.read=lambda url,timeout=12:xml if 'youtube.com/feeds' in url else b''
  with k.connect() as c:
   k.save(c,story(title='New science discovery',url='https://www.aljazeera.com/video/new-science'),now)
   k.enrich_media(c,now)
   k.save(c,story(title='New science discovery',url='https://www.aljazeera.com/video/new-science'),now+100)
  rows=k.feed({'mode':'latest','visual':True})['items'];assert {x['embedVideoId'] for x in rows}=={clip,'9VP9LVPAw5s'}
 finally:k.time.time=old_time
k.read=original_read
print('Exact Al Jazeera backfill, verified channel feed, matching dates and titles, trusted embeds, licensing and cached-post refresh passed')

"""News v19: translation checks per language, ready-made translations in the feed,
followed topics and likes in For you, mixed publishers, background summaries.
Run: python3 keryx-feed-v19.py <unpacked server>/ai"""
import sys,json,time,tempfile,threading
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
k.ai_allowed=lambda source:True   # publishers that say no to AI: keryx-no-ai.py
# Correct translations that the old checker rejected, and real mistakes it must still catch.
cases=[
 ('en','de','Inflation rose to 3.5% in November.','Die Inflation stieg im November auf 3,5 %.',True),
 ('en','de','Police said 1,200 people attended.','Laut Polizei nahmen 1.200 Menschen teil.',True),
 ('en','fr','Police said 1,200 people attended.','La police a indiqué que 1 200 personnes étaient présentes.',True),
 ('en','de','On 12 December, 40 people were evacuated.','40 Menschen wurden am 12. Dezember evakuiert.',True),
 ('nl','en','Het parlement stemt nu over de nieuwe wet.','Parliament is now voting on the new law.',True),
 ('ro','en','Guvernul vrea mai multe investiții în spitale.','The government wants more investment in hospitals.',True),
 ('en','fr','The company did not give any reason.','L’entreprise n’a donné aucune raison.',True),
 ('it','en','Il ministro ha detto che non ci sono rischi.','The minister said there are no risks.',True),
 ('de','en','Er hat keine Erklärung abgegeben.','He didn’t give an explanation.',True),
 ('en','nl','The suspect allegedly fled.','De verdachte zou zijn gevlucht.',True),
 ('en','de','The minister did not resign.','Der Minister trat zurück.',False),
 ('en','nl','The suspect allegedly fled.','De verdachte is gevlucht.',False),
 ('en','de','Inflation rose to 3.5%.','Die Inflation stieg auf 4,5 %.',False),
 ('ro','en','Ministrul nu a demisionat.','The minister resigned.',False),
 ('en','fr','See the website for more.','Voir https://evil.example pour plus.',False),
]
for src,dst,a,b,want in cases:
 assert k.translation_valid(a,b,src,dst)==want,(src,dst,b)
now=int(time.time())
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 def add(c,i,**kw):
  x=dict(dict(source='BBC News',topic='World',language='en',title=f'Story {i}',detail=f'Detail {i}.',url=f'https://www.bbc.com/news/{i}',stamp=now-i*3600),**kw)
  k.save(c,x,now);return x
 with k.connect() as c:
  rocket=add(c,20,title='SpaceX rocket reaches orbit',detail='The rocket carried two satellites.',source='The Guardian',topic='Space')
  for i in range(1,8):add(c,i,source=['BBC News','DW','France 24','Sky News'][i%4])
  add(c,8,source='NOS',language='nl',title='Kabinet neemt besluit',detail='Het kabinet heeft vandaag een besluit genomen.')
 # A followed topic is pushed up clearly in For you (30 hours worth).
 plain=[x['id'] for x in k.feed({'mode':'personal','viewer':'u1'})['items']]
 boosted=[x['id'] for x in k.feed({'mode':'personal','viewer':'u1','watch':['Rockets']})['items']]
 assert plain.index(rocket['id'])>4 and boosted.index(rocket['id'])==0,(plain.index(rocket['id']),boosted.index(rocket['id']))
 # "AI" in capitals matches a followed "Artificial intelligence"; Italian "ai" does not.
 assert 'artificialintelligence' in k.search_terms('New AI model released') and 'artificialintelligence' not in k.search_terms('Aiuti ai cittadini')
 assert 'artificialintelligence' in k.search_terms('Kunstmatige intelligentie') and 'artificialintelligence' in k.search_terms('Artificial intelligence')
 # Likes teach For you: liking Guardian stories lifts other Guardian stories.
 with k.connect() as c:g2=add(c,10,source='The Guardian',topic='Science',title='Glacier study',detail='Scientists measured a glacier.')
 before=[x['id'] for x in k.feed({'mode':'personal','viewer':'u2'})['items']].index(g2['id'])
 k.feed({'vote':rocket['id'],'value':1,'viewer':'u2'})
 after=[x['id'] for x in k.feed({'mode':'personal','viewer':'u2'})['items']].index(g2['id'])
 assert after<before,(before,after)
 # No two stories in a row from the same publisher when there is a choice.
 items=k.feed({'mode':'personal','viewer':'u3'})['items']
 assert all(a['source']!=b['source'] for a,b in zip(items,items[1:])),[x['source'] for x in items]
 # A finished translation is attached to the feed item, so the card opens translated.
 nos=next(x for x in k.feed({'mode':'latest'})['items'] if x['source']=='NOS')
 def model(body,lang,src,route):
  part=json.loads(body['messages'][1]['content'])
  return {'text':json.dumps({'title':'Cabinet takes decision','detail':'The cabinet made a decision today.'}),'mode':'pc'}
 out=k.translate({'translate':nos['id'],'lang':'en'},model,threading.Semaphore(1),'m')
 assert out.get('translated'),out
 again=next(x for x in k.feed({'mode':'latest','lang':'en'})['items'] if x['source']=='NOS')
 assert again['translated']['translated']['title']=='Cabinet takes decision'
 assert 'translated' not in next(x for x in k.feed({'mode':'latest','lang':'de'})['items'] if x['source']=='NOS')
 # Background translation never uses the small server model: offline is reported, not cached.
 with k.connect() as c:other=add(c,9,source='NOS',language='nl',title='Nieuwe trein',detail='Er rijdt een nieuwe trein.')
 offline=lambda body,*a:{'text':'','mode':'offline'} if body.get('_pc_only') else (_ for _ in ()).throw(AssertionError('server model used'))
 assert k.translate({'translate':other['id'],'lang':'en','background':True},offline,threading.Semaphore(1),'m')=={'error':'offline'}
 # Background summaries: an invalid summary is skipped, the next story still gets one.
 long_text=' '.join(['The city council approved a plan for the old harbour on Monday after a long debate.']*3)
 with k.connect() as c:
  a=add(c,1,title='Harbour plan approved',detail='The city council approved…',_evidence=long_text,sourceTruncated=True,hasMore=True,url='https://www.bbc.com/news/h1')
  b=add(c,2,title='Harbour vote',detail='Council voted…',_evidence=long_text,sourceTruncated=True,hasMore=True,url='https://www.bbc.com/news/h2')
 answers=iter([{'text':'Too short.'},{'text':'On Monday the city council approved a plan for the old harbour. The decision came after a long debate among council members. The plan sets out what will happen to the harbour area, which has been discussed for a long time.'}])
 class Resp:
  def __init__(s,data):s.data=data
  def __enter__(s):return s
  def __exit__(s,*a):pass
  def read(s):return json.dumps(s.data).encode()
 orig=k.urllib.request.urlopen
 k.urllib.request.urlopen=lambda req,timeout=0:Resp(next(answers))
 try:
  with k.connect() as c:k.prepare_reports(c,now)
 finally:k.urllib.request.urlopen=orig
 with k.connect() as c:docs={json.loads(r[0])['url']:json.loads(r[0]) for r in c.execute('SELECT doc FROM stories')}
 got=[u for u in ('https://www.bbc.com/news/h1','https://www.bbc.com/news/h2') if docs[u].get('_report')]
 assert len(got)==1,got
print('Translation checks per language, cached translations in the feed, followed topics, likes, mixing and background summaries passed')

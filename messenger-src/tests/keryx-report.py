"""Source-grounded background summary cache and inline expansion regression."""
import json,sys,tempfile,time,threading
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'server/ai'))
import keryx as k
k.ai_allowed=lambda source:True   # publishers that say no to AI: keryx-no-ai.py
now=int(time.time())
evidence='The city council approved a programme to plant trees along streets and around public buildings. The decision follows a consultation with residents. Maintenance staff will care for the newly planted trees. The city plans to publish details of the locations later.'
report='After consulting local people, council members agreed to increase the number of trees in public spaces and on roads. Municipal workers will look after them, while the locations are due to be announced later.'
x=dict(source='BBC News',title='Council approves tree programme',url='https://www.bbc.com/news/test',topic='World',language='en',stamp=now,detail=' '.join(evidence.split()[:22])+'…',sourceTruncated=True,hasMore=True,_evidence=evidence)
assert k.report_eligible(x) and k.valid_report(x,report)
assert not k.valid_report(x,evidence)
assert not k.valid_report(x,report+' The project costs 999 euros.')
assert not k.valid_report(x,report+' https://example.com')
# Paul2 (Dec 21: "I want more info"): summaries aim for 80–150 words and up to 180 are accepted.
long_x=dict(x,_evidence=' '.join([evidence]*6))
assert 150<=len(' '.join([report]*5).split())<=180 and k.valid_report(long_x,' '.join([report]*5))
assert len(' '.join([report]*6).split())>180 and not k.valid_report(long_x,' '.join([report]*6))
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 with k.connect() as c:k.save(c,x,now)
 key=x['id']
 def model(body,lang,src,route):
  assert body['_pc_only'] and route=='medium' and lang=='en'
  # A text of 40 words is asked for a short summary (Dec 22: asked for 80 words, the model made up the rest).
  assert 'at most 35 words' in body['messages'][0]['content'] and '80–150' not in body['messages'][0]['content'] and body['max_tokens']>=560
  assert json.loads(body['messages'][1]['content'])['detail']==evidence
  return {'text':report}
 assert k.ask({'report':key},model,threading.Semaphore(1),'mock','medium')['text']==report
 with k.connect() as c:k.save(c,dict(long_x,url=x['url']+'/long'),now);long_key=c.execute('SELECT id FROM stories WHERE id!=?',(key,)).fetchone()[0]
 def long_model(body,lang,src,route):
  assert '80–150 words' in body['messages'][0]['content'] and 'at most' not in body['messages'][0]['content']
  return {'text':report}
 assert k.ask({'report':long_key},long_model,threading.Semaphore(1),'mock','medium')['text']==report
 with k.connect() as c:c.execute('DELETE FROM stories WHERE id=?',(long_key,));c.commit()
 class Response:
  def __enter__(self):return self
  def __exit__(self,*args):pass
  def read(self):return json.dumps({'text':report})
 old=k.urllib.request.urlopen
 k.urllib.request.urlopen=lambda req,timeout:Response()
 try:
  with k.connect() as c:k.prepare_reports(c,now)
 finally:k.urllib.request.urlopen=old
 out=k.feed({'mode':'latest'})['items'][0]
 assert out['detail']==report and out['detailKind']=='summary' and not out['sourceTruncated']
 assert not any(field.startswith('_') for field in out)
 assert out['updated']>now
 def translation(body,*args):
  data=json.loads(body['messages'][1]['content'])
  assert data['detail']==report
  return {'text':json.dumps({'title':'Gemeente keurt bomenplan goed','detail':'Na overleg met bewoners besloot de gemeenteraad meer bomen te planten langs wegen en op openbare plaatsen. Gemeentewerkers zullen ze verzorgen. De locaties worden later bekendgemaakt.'})}
 assert k.translate({'translate':key,'lang':'nl','version':out['updated']},translation,threading.Semaphore(1),'mock')['translated']['detail']
 with k.connect() as c:k.save(c,dict(x),now+20)
 assert k.feed({'mode':'latest'})['items'][0]['detail']==report
 with k.connect() as c:k.save(c,dict(x,_evidence=evidence+' The decision was reversed.'),now+30)
 assert k.feed({'mode':'latest'})['items'][0]['detail']==x['detail']
print('Background report generation, validation, versioning, translation and cache invalidation passed')
# Article-matched public metadata can provide more evidence than a short RSS
# description. Do not use subscriber-only articleBody or unrelated cards.
parser=k.MediaHTML()
parser.feed('<meta property="og:title" content="'+x['title']+'"><script type="application/ld+json">'+json.dumps({'@type':'NewsArticle','headline':x['title'],'isAccessibleForFree':True,'articleBody':evidence})+'</script>')
short_story=dict(x,_evidence='Council approves plan.',detail='Council approves plan.',sourceTruncated=False)
k.page_evidence(parser,short_story)
assert k.source_evidence(short_story)==evidence and k.report_eligible(short_story)
for node in [{'@type':'NewsArticle','headline':x['title'],'isAccessibleForFree':False,'articleBody':evidence},{'@type':'NewsArticle','headline':'Different story','isAccessibleForFree':True,'articleBody':evidence}]:
 parser=k.MediaHTML();parser.feed('<script type="application/ld+json">'+json.dumps(node)+'</script>')
 story=dict(x,_evidence='Short excerpt.',detail='Short excerpt.')
 k.page_evidence(parser,story);assert '_pageEvidence' not in story
print('Public article metadata enrichment and paywall/unrelated-content exclusion passed')

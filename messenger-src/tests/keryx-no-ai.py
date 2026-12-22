"""Publishers that forbid AI, or shut AI robots out, get no summary, no translation and no Thaleon answers (Paul2,
Dec 22: "Yes, and all that block AI bots"). Made-up robots.txt and tdmrep.json files, no network.
Run: python3 keryx-no-ai.py <unpacked server>/ai"""
import json,sys,tempfile,time,urllib.error
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time());U='https://www.vrt.be/vrtnws/nl/2026/12/22/story/'
# what a robots.txt says
assert k.robots_say('User-agent: *\nDisallow: /search\n',U)==(True,True)
assert k.robots_say('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n',U)==(False,True)
assert k.robots_say('User-agent: PerplexityBot\nUser-agent: Bytespider\nDisallow: /\n',U)==(False,True)
assert k.robots_say('User-agent: Nefima\nDisallow: /\n',U)==(True,False)
assert k.robots_say('# Text and data mining is prohibited without permission\nUser-agent: *\nDisallow: /api\n',U)[0] is False
assert k.robots_say('User-agent: *\nDisallow: /\n',U)==(False,False) and k.robots_say('',U)==(True,True)
assert k.tdm_reserved([{'location':'/','tdm-reservation':1}]) and not k.tdm_reserved([{'location':'/','tdm-reservation':0}]) and not k.tdm_reserved({})
for t,w in (('<meta name="tdm-reservation" content="1">',1),('<meta content="1" name="tdm-reservation"/>',1),('<meta name="robots" content="index, noai">',1),('<meta name="robots" content="index,follow">',0),('<meta name="tdm-reservation" content="0">',0)):
 assert bool(k.NO_AI_META.search(t))==bool(w),t
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
 k.DB=Path(tmp)/'news.db';asked=[]
 site={'www.vrt.be':'User-agent: *\nDisallow: /search\n','www.theguardian.com':'User-agent: GPTBot\nDisallow: /\n','www.digi24.ro':403,'www.dw.com':'','www.ilpost.it':''}
 def read(url,timeout=12):
  asked.append(url);h,path=url.split('/')[2],url.split('/',3)[3]
  v=site.get(h)
  if v is None:raise urllib.error.URLError('no answer')
  if isinstance(v,int):raise urllib.error.HTTPError(url,v,'no',{},None)
  if path=='robots.txt':return v.encode()
  if h=='www.dw.com':return b'[{"location":"/","tdm-reservation":1}]'
  raise urllib.error.HTTPError(url,404,'no',{},None)
 k.read=read
 long=' '.join('The council said on Monday that number %d of the new trams will run in spring.'%i for i in range(12))
 def story(source,**more):
  x=dict(id=source,url='https://'+k.INTERNATIONAL[source][3]+'/a',source=source,title='New trams for the city',topic='World',language='en',stamp=now-60,updated=now-60,detail='The council said so.',_pageEvidence=long,_pageV=k.PAGE_V)
  x.update(_report='A summary in other words.',_reportV=3);x['_reportRev']=k.report_revision(x);x.update(more);return x
 names=['VRT NWS','The Guardian','Digi24','DW','Il Post','ANSA','tagesschau']
 with k.connect() as c:
  for n in names:
   x=story(n);c.execute('INSERT INTO stories VALUES(?,?,?,?)',(n,x['stamp'],x['updated'],json.dumps(x)));c.execute('INSERT INTO translations VALUES(?,?,?,?)',(n,'nl','r','{}'))
  c.commit()
  assert not k.ai_allowed('VRT NWS'),'a publisher nobody looked at yet counts as a no'
  k.check_ai_rules(c,now);k.forget_ai_text(c)
  assert [n for n in names if k.ai_allowed(n)]==['VRT NWS'],[n for n in names if k.ai_allowed(n)]
  assert k.ai_allowed('NASA')
  left={n:json.loads(d) for n,d in c.execute('SELECT id,doc FROM stories')}
  for n in names:
   no=n!='VRT NWS';assert ('_report' not in left[n])==no and ('_pageEvidence' not in left[n])==no,n
   shown=k.present_story(left[n]);assert bool(shown.get('noAI'))==no and (shown.get('detailKind')=='summary')!=no,n
   assert not no or shown['detail']=='The council said so.' and not k.report_eligible(left[n])
  assert [r[0] for r in c.execute('SELECT story FROM translations')]==['VRT NWS']
  # looked at once a day; a site that gave no answer again after an hour, and an old answer stays until then
  n=len(asked);k.check_ai_rules(c,now+600);assert len(asked)==n
  k.check_ai_rules(c,now+3700);assert any('tagesschau' in u for u in asked[n:]) and not any('www.vrt.be' in u for u in asked[n:])
  site['www.vrt.be']=None;k.check_ai_rules(c,now+90000);assert k.ai_allowed('VRT NWS')
  site['www.vrt.be']='User-agent: ClaudeBot\nDisallow: /\n';k.check_ai_rules(c,now+200000);assert not k.ai_allowed('VRT NWS')
 # Thaleon isn't even asked
 def never(*a,**b):raise AssertionError('AI was asked')
 assert k.translate({'translate':'ANSA','lang':'nl'},never,None,'m')=={'error':'noai'}
 assert k.ask({'story':'ANSA','q':'why?','lang':'en'},never,None,'m',None)=={'error':'noai'}
 # one page can say no as well
 k.ai_allowed=lambda source:True
 assert k.present_story(story('VRT NWS',_noAI=True)).get('noAI') and not k.report_eligible(story('VRT NWS',_noAI=True))
print('ok')

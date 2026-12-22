"""News opens from a ready list (Paul2, Dec 22: "one sees 3 dots, and then one has to wait like 10 seconds to actually
see the post"). The list must give every tab exactly what reading all stories gave, stay right while stories come,
change and go, and never keep the full texts in memory again.
Run: python3 keryx-ready.py <unpacked server>/ai"""
import sys,time,json,sqlite3,tempfile,hashlib,random,threading
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
now=int(time.time());H=3600;rnd=random.Random(5)
k.archive_search=lambda q,source=None:([],None)
k.SUGGEST['at']=1
SOURCES=[('BBC News','en'),('DW','en'),('Al Jazeera','en'),('tagesschau','de'),('NOS','nl'),('France 24','fr'),('ANSA','it'),('Digi24','ro')]
TOPICS=['World','Science','Business','Sport']
SUBJECTS=[('Ukraine','Kyiv says talks with Moscow go on'),('climate change','A report on climate change warns of floods'),('Nvidia','Nvidia shows a new chip'),
 ('Champions League','Champions League draw is made'),('Macron','Macron visits Lebanon'),("Côte d'Ivoire","Côte d'Ivoire votes on Sunday"),('COVID-19','COVID-19 cases rise again'),('rates','Central bank announces new rates')]
def story(i,**more):
 s,l=SOURCES[i%len(SOURCES)];subject,line=SUBJECTS[i%len(SUBJECTS)]
 x=dict(source=s,language=l,topic=TOPICS[i%len(TOPICS)],title='%s, report %d'%(line,i),detail='What %s wrote about %s in report %d. It was a long day.'%(s,subject,i),
  url='https://example.com/story/%d'%i,stamp=now-(i*7%400)*H-i,_evidence=('Paragraph about %s and more. '%subject)*6)
 if i%3:x['image']='https://example.com/p%d.jpg'%i
 x.update(more);return x
def ids_of(r):return [x['id'] for x in r.get('items',[])]
def old_way(b):
 # Without a list every request reads the stories themselves, as it always did.
 keep,k.BOARD=k.BOARD,{}
 try:return k.feed(dict(b))
 finally:k.BOARD=keep
def same(requests,what):
 assert k.ready_once(now) is not None,what
 shown=0
 for b in requests:
  a=old_way(b);z=k.feed(dict(b));a.pop('now',None);z.pop('now',None)
  assert json.dumps(a,sort_keys=True)==json.dumps(z,sort_keys=True),(what,b,ids_of(a),ids_of(z),a.get('count'),z.get('count'))
  shown+=len(a.get('items',()))+(a.get('count') or 0)
 assert shown>len(requests),(what,'the requests must show something',shown)
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 with k.connect() as c:
  for i in range(140):k.save(c,story(i),now-300)
  for i in range(140,150):k.save(c,story(i,scheduled=True,stamp=now+(i-144)*20*H),now-300)   # announced events, some long past
  for i in range(150,156):k.save(c,story(i,searchOnly=True,indexed=True),now-300)
  for i in range(156,162):k.save(c,dict(story(i),title=story(i-150)['title']),now-300)            # the same headline from another publisher
  c.execute('INSERT OR REPLACE INTO meta VALUES(?,?)',('test',now-300))
  keys=[r[0] for r in c.execute('SELECT id FROM stories ORDER BY stamp DESC')]
  for n in range(160):
   c.execute('INSERT OR REPLACE INTO votes VALUES(?,?,?)',(rnd.choice(keys[:80]),hashlib.sha256(('u%d'%rnd.randint(1,6)).encode()).hexdigest(),rnd.choice((1,1,-1))))
  c.commit()
 pubs=[s for s,_ in SOURCES]
 R=[]
 for mode in ('personal','top','latest','today','following','publisher','search','upcoming',None):
  for viewer in ('u1','u4',''):
   base=dict(mode=mode,viewer=viewer,lang='en')
   R+=[base,dict(base,offset=20),dict(base,offset=140),dict(base,topics=TOPICS[:2]),dict(base,visual=True),dict(base,source='DW'),dict(base,publishers=pubs[:3]),
    dict(base,publishers=pubs[2:],seen=keys[:20],offset=20),dict(base,ids=keys[5:60:3]),dict(base,ids=[]),dict(base,seen=keys[:20]),dict(base,start=now-90*H,end=now-20*H),
    dict(base,fresh=now-600),dict(base,fresh=now-600,count=True),dict(base,fresh=now-3*86400,count=True,topics=TOPICS[1:]),dict(base,fresh=now+H,count=True),
    dict(base,watch=['ukraine']),dict(base,watch=['climate change','nvidia'],seen=keys[3:23]),dict(base,watch=["cote d'ivoire",'covid-19','']),dict(base,watch=['nothing like it']),
    dict(base,query='ukraine'),dict(base,query='ukr'),dict(base,query='champions lea',offset=20),dict(base,query='covid-19'),dict(base,query='report 15'),dict(base,query='qqqzzz'),
    dict(base,query='nvidia',source='tagesschau'),dict(base,query='the',topics=['Sport'],visual=True)]
 R+=[dict(mode='top',viewer='u2',lang='de'),dict(mode='top',viewer='u2',lang='ro',offset=20)]+[dict(mode='top',viewer='u1',lang='en',event=e) for e in keys[:40:4]]
 same(R,'at the start')
 # The list is what answers when it is there.
 assert k.ready(now) is k.BOARD and k.BOARD['whole'] and len(k.BOARD['rows'])==162
 # Stories come, change and go: after its next round the list says what the stories say.
 with k.connect() as c:
  for i in range(200,212):k.save(c,story(i,stamp=now-i),now)
  x=json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(keys[2],)).fetchone()[0])
  x.update(title='Quite another headline about Nvidia',detail='Nothing about the first subject any more.',_evidence='');c.execute('UPDATE stories SET doc=? WHERE id=?',(json.dumps(x),keys[2]))
  c.execute('DELETE FROM stories WHERE id IN (?,?)',(keys[4],keys[9]));c.execute('INSERT OR REPLACE INTO meta VALUES(?,?)',('test',now));c.commit()
  assert c.execute('SELECT count(*) FROM lean').fetchone()[0]==162-3,'a story that was written or removed loses its row at that moment'
 before=k.BOARD
 same(R,'after new, changed and removed stories')
 assert k.BOARD is not before and len(k.BOARD['rows'])==172 and keys[4] not in k.BOARD['rows']
 with k.connect() as c:
  assert c.execute('SELECT count(*) FROM lean').fetchone()[0]==c.execute('SELECT count(*) FROM leantext').fetchone()[0]==172,'every row has its text, and no text is left without its row'
 # A round in which nothing happened leaves the list as it is.
 held=k.BOARD;assert k.ready_once(now) is held and k.BOARD is held
 # What a reader follows is found once and then kept up: the changed story left "ukraine" (or never was in it), new ones joined.
 for words in (('ukraine',),('nvidia',)):
  with k.connect() as c:
   truth={key for key,doc in c.execute('SELECT id,doc FROM stories') if all(t.search(k.searchable(json.loads(doc))) for t in k.follow_terms(words))}
  assert k.FOLLOW[words][0]==truth and truth,(words,len(k.FOLLOW[words][0]),len(truth))
 assert keys[2] in k.FOLLOW[('nvidia',)][0]
 # A like counts at once, without a new list.
 liked=ids_of(k.feed(dict(mode='personal',viewer='u9',lang='en')))
 for key in liked[10:14]:k.feed(dict(vote=key,value=1,viewer='u9'))
 assert k.BOARD is held
 same([dict(mode='personal',viewer='u9',lang='en'),dict(mode='top',viewer='u9',lang='en')],'after likes')
 # Another program is writing (the feed reader holds the database): the round gives up quietly, a changed story keeps
 # its place, a new one waits, and the answer still comes at once.
 other=sqlite3.connect(k.DB,timeout=1);other.isolation_level=None
 other.execute('BEGIN IMMEDIATE')
 x=story(300,stamp=now-5);other.execute('INSERT INTO stories VALUES(?,?,?,?)',('f'*20,x['stamp'],now,json.dumps(dict(x,id='f'*20))))
 doc=json.loads(other.execute('SELECT doc FROM stories WHERE id=?',(keys[20],)).fetchone()[0]);doc['title']+=' (updated)'
 other.execute('UPDATE stories SET doc=? WHERE id=?',(json.dumps(doc),keys[20]));other.execute('COMMIT')
 other.execute('BEGIN IMMEDIATE')
 t=time.time();B=k.ready_once(now);waited=time.time()-t
 assert B is not None and waited<6,waited
 assert keys[20] in B['rows'] and 'f'*20 not in B['rows'] and B['left']=={keys[20],'f'*20}
 assert ids_of(k.feed(dict(mode='latest',lang='en')))
 other.execute('COMMIT');other.close()
 same(R[:60],'after the other program let go')
 assert 'f'*20 in k.BOARD['rows'] and not k.BOARD['left']
 # Rows from an older version of the server are made again, a few hundred a round, and the list answers meanwhile.
 with k.connect() as c:c.execute('UPDATE lean SET v=1');c.commit()
 assert k.ready_once(now) is not None
 with k.connect() as c:assert c.execute('SELECT count(*) FROM lean WHERE v<>?',(k.LEAN_V,)).fetchone()[0]==0
 same(R[:30],'after the rows were made again')
 # While the rows are made for the first time there is no list, and News answers the old way.
 with k.connect() as c:c.execute('DELETE FROM lean');c.execute('DELETE FROM leantext');c.commit()
 k.BOARD={}
 assert k.ready(now) is None and ids_of(k.feed(dict(mode='personal',lang='en')))
 other=sqlite3.connect(k.DB,timeout=1);other.isolation_level=None;other.execute('BEGIN IMMEDIATE')
 assert k.ready_once(now) is None and k.ready(now) is None,'a list without the stories is not used'
 other.execute('COMMIT');other.close()
 assert k.lean_all()==173 and k.ready_once(now) is not None
 # A list nobody keeps up (keep() stopped) is not trusted for long.
 assert k.ready(now+100) is k.BOARD and k.ready(now+600) is None
 # The status page can tell how News is doing.
 st=k.status();assert st['list']=='ready' and st['stories']==173 and st['typical_ms']>=0 and st['slowest_ms']>=st['typical_ms'] and 0<=st['busy_percent']<100,st
 # The full texts are not kept in memory, and the Search list holds each word once.
 assert not hasattr(k._index,'cache_info'),'the full text of every story is not kept in memory'
 rows,names,words,first=k.suggest_build(now)
 assert rows and all(len(r[4].split())==len(set(r[4].split())) for r in rows)
 # Nobody waits for the All sides groups: they are made ahead, and a reader gets the ones that are there.
 k.TOP_CACHE.clear();k.TOP_CACHE['key']=None
 with k.connect() as c:
  last=c.execute('SELECT max(v) FROM meta').fetchone()[0]
  assert k.top_scores(c,now,last,wait=False) is None
 assert k.top_keep_once(now) is True and k.top_keep_once(now) is False
 with k.connect() as c:
  made=k.TOP_CACHE['key']
  assert k.top_scores(c,now+1200,last,ahead=True)['key']==made,'groups a few minutes old answer'
  assert k.top_scores(c,now+1200,last,wait=False,ahead=False) is None
  assert k.top_scores(c,now+3000,last,ahead=True)['key']!=made,'groups older than half an hour are made again by whoever asks'
print('Ready list: %d requests answered exactly as before, through new, changed and removed stories, likes, a busy database and a first start'%len(R))

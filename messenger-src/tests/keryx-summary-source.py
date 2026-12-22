"""What Thaleon may write a News summary from, and which sentences of a summary stand (Paul2, Dec 22: "fact check some
things that Thaleon says to make sure it isn't hallucinated"). Read against the publishers' own pages on the live site,
8 of 43 summaries held a wrong or made-up statement. Two causes are tested here:
1. a page's link headlines of other stories reached Thaleon as if they were text of the article;
2. under three-line agency reports the model filled the asked length with sentences about "the article" and with
   causes and consequences the text never gave.
Made-up articles in the shape of the real pages. Run: python3 keryx-summary-source.py <unpacked server>/ai"""
import json,sys,tempfile,threading,time
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k
k.ai_allowed=lambda source:True   # publishers that say no to AI: keryx-no-ai.py
now=int(time.time())

# 1. The page reader. An agency page: one paragraph of article, a hundred teaser cards, the same notice many times.
TITLE='Gas price falls to its lowest level since August'
OWN=('The price of gas fell on the Amsterdam exchange on Monday to its lowest level since the end of August. Contracts '
 'for January lost 7.5 percent and closed at 66.3 euros per megawatt hour. Traders pointed to strong deliveries of '
 'liquefied gas and to mild weather expected over the coming days. Storage sites in Europe are 55.7 percent full, in '
 'Germany 44.6 percent and in Italy 72.6 percent.')
LINKED='The fall follows a week of <a href="/a">record deliveries at the terminals in Rotterdam and Zeebrugge</a>, <a href="/b">the grid operators of both countries reported on Sunday evening</a>.'
TEASERS=['New register for orphans to enter into force in the first months of 2027','Storm Diane leaves thousands without power in northern Portugal',
 'Ukraine strikes the Kerch bridge again, rail traffic suspended','Read also: Hundreds of electric cars burn in a Spanish port, damage in the millions']
NOTICE='Partner content: multimedia items made together with companies or public bodies.'
page=('<html><head><meta property="og:title" content="'+TITLE+'"></head><body><main><article><h1>'+TITLE+'</h1><p>'+OWN+'</p><p>'+LINKED+'</p></article>'
 +''.join('<article><p class="title"><a href="/n/%d"><span>%s</span></a></p></article>'%(i,t) for i,t in enumerate(TEASERS[:3]))
 +'<p>Read also: <a href="/n/9">'+TEASERS[3][11:]+'</a></p>'
 +('<article><p>'+NOTICE+'</p></article>')*4
 +'<p>Fast, detailed, checked. News in your inbox every morning at seven.</p></main></body></html>')
parser=k.MediaHTML();parser.feed(page)
x=dict(source='ANSA',title=TITLE,url='https://www.ansa.it/test',topic='World',language='en',stamp=now,detail='The price of gas fell on Monday.',_evidence='The price of gas fell on Monday.')
k.page_evidence(parser,x)
text=x['_pageEvidence']
assert OWN in text,text
# a real sentence stays, however many links it carries
assert 'record deliveries at the terminals in Rotterdam' in text and text.rstrip().endswith('Sunday evening.'),text
for t in TEASERS:assert t[11:40] not in text,(t,text)
assert 'Partner content' not in text and 'inbox' not in text,text
assert x['_pageV']==k.PAGE_V
print('page reader: the article and its own sentences are kept; teaser headlines, "read also" and repeated notices are not')

# 2. Text of the older reader is read again, and the summary written from it is not shown meanwhile where it is known bad.
POLLUTED=OWN+' '+' '.join(TEASERS)
GOOD=('Gas became cheaper on the Amsterdam exchange on Monday and reached its lowest level since late August. January contracts '
 'dropped 7.5 percent to 66.3 euros per megawatt hour, as deliveries of liquefied gas stayed strong and mild weather is expected.')
BAD=GOOD+' The new law will enter into force in the first months of 2027.'
old=dict(x);old.pop('_pageV');old['_pageEvidence']=POLLUTED
assert k.old_page(old) and k.valid_report(old,BAD)   # the older text carried the stray headline, so the old check let it through
old.update(_report=BAD,_reportRev=k.report_revision(old),_reportV=2)
assert k.present_story(old).get('detailKind')!='summary'
other=dict(old,source='BBC News');other['_reportRev']=k.report_revision(other);assert k.present_story(other).get('detailKind')=='summary'   # elsewhere it stays until the page is read again
k.page_evidence(parser,old)
assert old['_pageV']==k.PAGE_V and not k.old_page(old) and 'Kerch' not in old['_pageEvidence']
assert old['_reportRev']!=k.report_revision(old) and k.present_story(old).get('detailKind')!='summary'   # the text changed: write it again
assert not k.valid_report(old,BAD) or k.tidy_report(old,BAD)==GOOD
# a page that no longer gives enough text leaves no old text behind
empty=k.MediaHTML();empty.feed('<html><head><meta property="og:title" content="'+TITLE+'"></head><body><article><p>Short.</p></article></body></html>')
gone=dict(x,_pageEvidence=POLLUTED);gone.pop('_pageV');k.page_evidence(empty,gone)
assert '_pageEvidence' not in gone and gone['_pageV']==k.PAGE_V
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 fresh=dict(x)
 with k.connect() as c:k.save(c,dict(fresh),now)
 with k.connect() as c:k.save(c,dict(source=x['source'],title=TITLE,url=x['url'],topic='World',language='en',stamp=now,detail=x['detail'],_evidence=x['_evidence']),now+60)
 with k.connect() as c:kept=json.loads(c.execute('SELECT doc FROM stories').fetchone()[0])
 assert kept.get('_pageV')==k.PAGE_V and kept.get('_pageEvidence')==text   # the next read of the feed keeps the mark
print('older page text: read again, its summary hidden on the known site, and the mark survives the next feed read')

# 3. Sentences the text does not carry. The story is the short agency report.
flash=dict(source='ANSA',title='Oil falls, WTI drops to 81.44 dollars',url='https://www.ansa.it/oil',topic='Economy',language='en',stamp=now,
 detail='Oil is falling again this morning.',_evidence='Oil is falling again this morning. The US benchmark crude WTI is traded at 81.44 dollars a barrel, down 0.28 percent, while Brent falls 0.23 percent to 90.40 dollars. Traders in London spoke of thin dealing before the holidays.')
FACTS='The price of oil is down this morning. US crude WTI falls 0.28 percent to 81.44 dollars a barrel, and Brent loses 0.23 percent and stands at 90.40 dollars. London traders report thin dealing before the holidays.'
PADDING=[' The news concerns global energy markets, with a decline linked to demand forecasts and supply dynamics.',
 ' The trend influences the world economy, particularly countries that depend on exporting petroleum.',
 ' The article mentions events such as a storm in Portugal, but gives no specific details about them.']
padded=FACTS+''.join(PADDING)
assert k.tidy_report(flash,padded)==FACTS,k.tidy_report(flash,padded)
assert not k.valid_report(flash,padded) and k.valid_report(flash,k.tidy_report(flash,padded))
# a paraphrase in other words stays, and so does a sentence that is all quotation marks and abbreviations
para='Crude is cheaper again on Tuesday morning. The American benchmark WTI lost 0.28 percent and is traded at 81.44 dollars a barrel, while Brent is down 0.23 percent at 90.40 dollars.'
assert k.tidy_report(flash,para)==para
us=dict(flash,title='U.S. President meets the chancellor',_evidence='The U.S. President met the German chancellor in Washington on Monday. "We agreed on almost everything," the chancellor said after the talks. Both announced a joint statement on trade for the coming week, and the chancellor invited the president to Berlin.')
quote='The U.S. President met the German chancellor in Washington on Monday. The chancellor said: "We agreed on almost everything." A joint statement on trade is to follow in the coming week.'
assert k.tidy_report(us,quote)==quote,k.tidy_report(us,quote)
# "Article 5" is a thing in the news, not the article
nato=dict(flash,title='Ministers discuss Article 5',_evidence='The defence ministers discussed Article 5 of the alliance treaty in Brussels on Monday. Article 5 says that an attack on one member is an attack on all members of the alliance.')
five='The article 5 of the treaty was the subject of the ministers in Brussels on Monday. Article 5 says an attack on one member counts as an attack on all.'
assert k.tidy_report(nato,five)==five
# the same in the other languages of the feed
for lang,meta in [('it',"L'articolo menziona anche altri eventi, ma non fornisce dettagli specifici."),('it','La notizia riguarda i mercati energetici globali e le dinamiche di offerta.'),
  ('de','Der Artikel erwähnt außerdem weitere Ereignisse ohne genauere Einzelheiten.'),('nl','Het artikel noemt verder nog enkele andere gebeurtenissen zonder details.'),
  ('fr',"L'article mentionne également d'autres événements sans donner de détails."),('ro','Articolul menționează și alte evenimente, fără detalii specifice.'),
  ('es','El artículo menciona también otros sucesos sin ofrecer detalles concretos.')]:
 y=dict(flash,language=lang)
 assert k.tidy_report(y,FACTS+' '+meta)==FACTS,(lang,k.tidy_report(y,FACTS+' '+meta))
print('summary sentences: padding and sentences about "the article" are taken out in seven languages, paraphrases stay')

# 4. Stored summaries are held against the rule once; new ones before they are saved; short texts are asked for few words.
with tempfile.TemporaryDirectory() as tmp:
 k.DB=Path(tmp)/'news.db'
 long_text=' '.join([flash['_evidence']]*1+['Analysts at two banks said the market expects stocks to rise further in January. The producers meet again in Vienna on the fourth of the month to decide on output. Prices had climbed for three weeks before the fall. Refineries in Asia bought less than in November, traders in Singapore said on Monday.'])
 story=dict(flash,_evidence=long_text)
 stored=FACTS+' Analysts expect stocks to rise further in January, and producers meet again in Vienna to decide on output.'+PADDING[1]
 with k.connect() as c:
  k.save(c,story,now);key=story['id']
  doc=json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(key,)).fetchone()[0])
  doc.update(_report=stored,_reportRev=k.report_revision(doc),_reportV=2)
  c.execute('UPDATE stories SET doc=? WHERE id=?',(json.dumps(doc),key))
  # Summaries from before they carried a version (most of what the live site showed on Dec 22, and the first pass left
  # them out): one with padding, one that is fine, and one that names a bank the text never mentions and so never showed.
  older={}
  for name,title,report in (('padded','Oil slips again as traders wind down before the holidays',stored),
    ('fine','Oil lower in thin dealing, WTI at 81.44 dollars',stored[:-len(PADDING[1])]),
    ('named','Oil eases as the year ends, Brent at 90.40 dollars',FACTS+' Goldman Sachs had warned its clients of this.')):
   o=dict(story,title=title,url='https://www.ansa.it/oil-'+name,stamp=now-600);k.save(c,o,now);older[name]=o['id']
   doc=json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(o['id'],)).fetchone()[0])
   doc.update(_report=report,_reportRev=k.report_revision(doc))
   c.execute('UPDATE stories SET doc=? WHERE id=?',(json.dumps(doc),o['id']))
  c.commit()
 shown=lambda:{x['id']:x for x in k.feed({'mode':'latest'})['items']}
 stored_doc=lambda i:json.loads(k.connect().execute('SELECT doc FROM stories WHERE id=?',(i,)).fetchone()[0])
 assert k.feed({'mode':'latest'})['items'][0]['detail']==stored
 assert shown()[older['padded']]['detail']==stored and shown()[older['named']].get('detailKind')!='summary'
 class Response:
  def __init__(self,text):self.text=text
  def __enter__(self):return self
  def __exit__(self,*args):pass
  def read(self):return json.dumps({'text':self.text})
 asked=[]
 old_open=k.urllib.request.urlopen
 k.urllib.request.urlopen=lambda req,timeout:(asked.append(1),Response(padded))[1]
 try:
  with k.connect() as c:k.prepare_reports(c,now)
  out=k.feed({'mode':'latest'})['items'][0]
  assert out['detail']==stored[:-len(PADDING[1])] and out['detailKind']=='summary' and out['updated']>now,out['detail']
  assert not asked   # a stored summary that still stands is not written again
  now_shown=shown()
  assert now_shown[older['padded']]['detail']==stored[:-len(PADDING[1])] and now_shown[older['padded']]['detailKind']=='summary',now_shown[older['padded']]['detail']
  assert now_shown[older['fine']]['detail']==stored[:-len(PADDING[1])] and now_shown[older['fine']]['detailKind']=='summary'
  assert stored_doc(older['padded'])['_reportV']==3 and stored_doc(older['fine'])['_reportV']==3
  assert now_shown[older['named']].get('detailKind')!='summary' and '_reportV' not in stored_doc(older['named'])   # still hidden, never marked as checked
  with k.connect() as c:
   k.save(c,dict(flash),now+5)   # the short report again: its text changed, so the summary is written anew
   k.prepare_reports(c,now+5)
  out=k.feed({'mode':'latest'})['items'][0]
  assert asked and out['detail']==FACTS and out['detailKind']=='summary',out['detail']
 finally:k.urllib.request.urlopen=old_open
 seen=[]
 def model(body,lang,src,route):
  seen.append(body['messages'][0]['content']);return {'text':FACTS}
 with k.connect() as c:
  doc=json.loads(c.execute('SELECT doc FROM stories WHERE id=?',(key,)).fetchone()[0])
  for field in ('_report','_reportRev','_reportV','_reportTried'):doc.pop(field,None)
  c.execute('UPDATE stories SET doc=? WHERE id=?',(json.dumps(doc),key));c.commit()
 k.ask({'report':key},model,threading.Semaphore(1),'mock','medium')
 assert 'at most 35 words' in seen[-1] and '80–150' not in seen[-1] and 'never what “the article” does' in seen[-1],seen[-1]
print('stored summaries are tidied once, also those from before summaries carried a version; new ones before saving; a short report is asked for a short summary')

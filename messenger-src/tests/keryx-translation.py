"""Exercise the actual feed translation endpoint with a deterministic model fixture.
Run from a checkout containing server/ai, or pass its path as the first argument.
"""
import json, sys, tempfile, time, threading
from pathlib import Path
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else 'server/ai')
import keryx as k

# Deliberately include a negation and number. Every target must preserve both.
samples={
 'en': {'title':'Satellite test delayed','detail':'The satellite did not launch during the test on 12 December. The team will review the results.','brief':'The satellite did not launch on 12 December.','previous':'The launch was planned for 12 December.'},
 'it': {'title':'Test del satellite rinviato','detail':'Il satellite non è stato lanciato durante il test del 12 dicembre. Il team esaminerà i risultati.','brief':'Il satellite non è stato lanciato il 12 dicembre.','previous':'Il lancio era previsto per il 12 dicembre.'},
 'de': {'title':'Satellitentest verschoben','detail':'Der Satellit wurde während des Tests am 12. Dezember nicht gestartet. Das Team wird die Ergebnisse prüfen.','brief':'Der Satellit wurde am 12. Dezember nicht gestartet.','previous':'Der Start war für den 12. Dezember geplant.'},
 'nl': {'title':'Satelliettest uitgesteld','detail':'De satelliet is tijdens de test op 12 december niet gelanceerd. Het team zal de resultaten bekijken.','brief':'De satelliet is op 12 december niet gelanceerd.','previous':'De lancering was gepland voor 12 december.'},
 'fr': {'title':'Essai du satellite reporté','detail':'Le satellite n’a pas été lancé pendant l’essai du 12 décembre. L’équipe examinera les résultats.','brief':'Le satellite n’a pas été lancé le 12 décembre.','previous':'Le lancement était prévu le 12 décembre.'},
 'ro': {'title':'Testul satelitului a fost amânat','detail':'Satelitul nu a fost lansat în timpul testului din 12 decembrie. Echipa va analiza rezultatele.','brief':'Satelitul nu a fost lansat pe 12 decembrie.','previous':'Lansarea era planificată pentru 12 decembrie.'}
}
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'translation.db';now=int(time.time());calls=[];lock=threading.Semaphore(1)
 with k.connect() as c:
  for lang,fields in samples.items():
   x=dict(fields,source='NASA',topic='Space',stamp=now,language=lang,url='https://www.nasa.gov/test-'+lang)
   k.save(c,x,now)
 def mock(body,lang,src,route):
  calls.append((lang,route));assert k.languages[lang] in body['messages'][0]['content'];data=json.loads(body['messages'][1]['content'])
  return {'text':json.dumps({key:samples[lang][key] for key in data},ensure_ascii=False)}
 def fail(*args):raise AssertionError('cached and same-language items must not use a model')
 stories={x['language']:x for x in k.feed({'mode':'latest'})['items']}
 for source,x in stories.items():
  for target in samples:
   body={'translate':x['id'],'lang':target,'version':x['updated']}
   if source==target:
    assert k.translate(body,fail,lock,'model')=={'same':True};continue
   response=k.translate(body,mock,lock,'model');assert response=={'from':source,'lang':target,'translated':samples[target]}, (source,target,response)
   assert k.translate(body,fail,lock,'model')==response
 print('All 30 source/target combinations and 6 native-language cases passed')
 x=stories['en'];base=dict(translate=x['id'],lang='it',version=x['updated']);assert k.translate(dict(base,version=x['updated']+1),fail,lock,'model')['error']=='changed'
 with k.connect() as c:c.execute('DELETE FROM translations WHERE story=? AND lang=?',(x['id'],'it'))
 for altered in [dict(samples['it'],detail=samples['en']['detail']),dict(samples['it'],detail=samples['it']['detail'].replace('12','13')),dict(samples['it'],detail=samples['it']['detail'].replace('non ','')),dict(samples['it'],detail='https://example.com'),dict(samples['it'],previous='')]:
  result=k.translate(base,lambda *a:{'text':json.dumps(altered)},lock,'model');assert result=={'error':'translation'},result
 # An invalid field is retried independently, keeping successful fields.
 calls_before=[]
 def repair(body,lang,src,route):
  data=json.loads(body['messages'][1]['content']);calls_before.append(set(data))
  if len(calls_before)==1:return {'text':'Translation:\n```json\n'+json.dumps(dict(samples['it'],detail=samples['it']['detail'].replace('12','13')))+'\n```'}
  assert set(data)=={'detail'}
  return {'text':json.dumps({'detail':samples['it']['detail']})}
 assert k.translate(base,repair,lock,'model')['translated']==samples['it']
 assert calls_before==[set(samples['en']),{'detail'}]
 with k.connect() as c:c.execute('DELETE FROM translations WHERE story=? AND lang=?',(x['id'],'it'))
 stale=k.translate(dict(base,version=x['updated']+1),fail,lock,'model')
 assert stale['error']=='changed' and stale['story']['title']==x['title'] and stale['story']['updated']==x['updated']
 assert not any(key.startswith('_') for key in stale['story'])
 assert k.translate(base,mock,lock,'model')['translated']==samples['it']
 print('Stale version, untranslated passage, changed numbers, negation, links, missing field and recovery checks passed')

import sys,json,threading
sys.path.insert(0,'server/ai')
import p2athena as a
q='mY TOTAL GRADE ARE 70% exams and 30% tests'
assert a.chat({'question':'   '},None,None,None,False,'en')['error']=='empty'
assert json.loads(a._compact_user({},[],q,''))['student_message']==q
last='What are you studying?'
assert json.loads(a._compact_user({},[['a',last]],q,''))['your_last_question']==last
# Force the model output to be the same erroneous response from the phone.
orig=a._model_json
a._model_json=lambda *args,**kwargs:({'intent':'chat','reply':'Your last question was empty. What is missing from your study plan?'},'basic',None)
try:
 assert a.chat({'question':q,'context':'{}'},None,threading.Semaphore(1),'mock',False,'en')['error']=='model'
finally:a._model_json=orig
print('Nonempty question preserved; false empty-message answer rejected')

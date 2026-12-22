"""All sides: the groups must come out the same on every start of the server. Python goes through a set of words in
another order on every start, and one rule of the matcher took the names of a group in that order (found on the live
site on Dec 22: one story was one group on one start and two groups on the next). Runs the stories of the hard test on
four starts and compares the groups.
Run: python3 keryx-sides-stable.py <unpacked server>/ai"""
import os,subprocess,sys
from pathlib import Path
hard=Path(__file__).with_name('keryx-sides-hard.py');seen={}
for seed in ('1','2','3','4'):
 out=subprocess.run([sys.executable,str(hard),sys.argv[1]],capture_output=True,text=True,env=dict(os.environ,PYTHONHASHSEED=seed)).stdout
 line=[l for l in out.splitlines() if l.startswith('groups ')]
 assert line,('the hard test printed no groups',out[-300:])
 seen[seed]=line[0]
print(seen)
assert len(set(seen.values()))==1,('the groups differ from one start of the server to the next',seen)
print('keryx-sides-stable: ok')

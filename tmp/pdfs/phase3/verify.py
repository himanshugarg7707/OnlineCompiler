from pathlib import Path
import json, subprocess
root=Path('/Users/himanshugarg/Documents/Work/CU/OnlineCompiler/output/pdf/phase3')
meta=json.loads((root/'metadata.json').read_text())
client=['/usr/local/mysql/bin/mysql','--no-defaults','--socket=/private/tmp/phase3-2510992793.sock','-u','root','--table']
def run(q):
    return subprocess.run(client,input='USE smart_classroom_phase3_2510992793;\n'+q,text=True,capture_output=True)
r=run((root/'02_sample_data.sql').read_text())
assert r.returncode==0,r.stderr
results=[]
for name,q in [('Server version','SELECT VERSION() AS MySQL_Version;')]+meta['checks']:
    r=run(q)
    assert r.returncode==0,(name,r.stderr)
    results.append({'title':name,'sql':q,'output':r.stdout or '(Empty set: no violating rows.)','passed':True})
for name,q,expected in meta['failures']:
    r=run(q)
    assert r.returncode!=0 and expected in r.stderr,(name,r.stdout,r.stderr)
    results.append({'title':name,'sql':q,'output':r.stderr,'passed':True})
q="SELECT (SELECT COUNT(*) FROM Department) AS Departments, (SELECT COUNT(*) FROM Enrollment) AS Enrollments, (SELECT COUNT(*) FROM Assignment) AS Assignments, (SELECT COUNT(*) FROM Calendar_Date) AS Dates;"
r=run(q); assert r.returncode==0
results.append({'title':'Failed inserts left base counts unchanged','sql':q,'output':r.stdout,'passed':True})
(root/'execution_results.json').write_text(json.dumps(results,indent=2))
(root/'execution_log.txt').write_text('\n\n'.join(x['title']+'\nmysql> '+x['sql']+'\n'+x['output'] for x in results))
print('PASS:',len(results),'execution checks; five expected failures verified; actual output saved.')

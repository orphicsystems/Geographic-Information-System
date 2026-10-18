"""Execute three author-owned synthetic investigations through the actual NCP runner.

These are offline integration dossiers, not genuine-source or canonical admissions.
"""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.runtime import bind_ncp
from wls.ncp import domain_recording,execute,reopen
from wls.evidence import build_packet,verify_packet,findings
from wls.codec import digest

T='2026-10-18T17:00:00Z'
bundle=json.loads((ROOT/'fixtures/synthetic/investigations.json').read_text())
rows={r['id'].split(':',1)[1]:r for r in bundle['projection']['rows']}
def base(key):
 r=rows[key]
 return {'id':r['id'],'availableAt':r['availableAt'],'support':[s['artifactRef'] for s in r['assertion']['support']]}
materials=[]
for key,region,value,suppressed in [('pp-us','fixture:region-a','60',False),('pp-ca','fixture:region-b','30',False),('pp-ca',None,'10',True)]:
 r=base(key)
 if suppressed:r['id']='fixture-row:unmapped-material'
 r.update(material='fixture:polypropylene',classification='fixture:unresolved-HS-edition',period='fixture:period',unit='kg',region=region,value=value,suppressed=suppressed)
 materials.append(r)
event=base('401-restriction');event.update(routeNodes=['fixture:401'],direction='east',modes=['road'],effectiveFrom='2026-10-18T14:00:00Z',effectiveTo='2026-10-18T16:00:00Z',eventStatus='planned')
proc=[]
for key,status,spec,deadline in [('proc-v1','open','polypropylene; tensile report','2026-11-02T17:00:00-05:00'),('proc-v2','amended','glass reinforced polypropylene; tensile and impact reports','2026-11-05T17:00:00-05:00')]:
 r=base(key);r.update(providerId='wls.authored-fixture.v1',procedureId='fixture-procedure:polymer-001',lotId='fixture-lot:1',status=status,specification=spec,deadline=deadline,capabilities=['polymer-moulding'])
 if key=='proc-v2':r['supersedes']=rows['proc-v1']['id']
 proc.append(r)
inputs={
 'materials':('wls.material-exposure.v1',dict(records=materials,cutoff=T,material='fixture:polypropylene',classification='fixture:unresolved-HS-edition',period='fixture:period',unit='kg')),
 'corridor':('wls.corridor-evidence.v1',dict(records=[event],cutoff=T,route_nodes=['fixture:401'],direction='east',mode='road',dispatch_at='2026-10-18T15:00:00Z')),
 'procurement':('wls.procurement-revisions.v1',dict(records=proc,cutoff=T,capabilities=['polymer-moulding']))}
gate=dict(state='allowed',reviewedTermsRef='fixture:author-owned',reviewer='fixture:author',rightsVersion='fixture:internal-v1',reviewedAt='2026-10-18T00:00:00Z',effectiveFrom='2026-10-18T00:00:00Z',expiresAt='2026-10-19T00:00:00Z')
profile={'allowedProducts':list(inputs),'gates':{'redistribution':gate}}
registry=bind_ncp()
output=ROOT/'fixtures/offline-dossiers';output.mkdir(exist_ok=True)
for product,(operation,payload) in inputs.items():
 refs=sorted({ref for r in payload['records'] for ref in r['support']})
 run=domain_recording(payload,refs,mode='synthetic-main')
 execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},operation,payload)
 if result is None:raise ValueError(execution)
 assert reopen(execution,result)==result
 investigation={'schema':'wls.offline-investigation.v1','product':product,'dataMode':'synthetic-main','canonicalAdmission':False,
  'run':run,'execution':execution,'result':result,'inputDigest':digest(payload),'inputs':payload,
  'findings':[f for ref in refs for f in findings(ref,bytes_ok=True)],
  'limitations':bundle['projection']['limitations']+bundle['projection']['coverageWarnings']+['Offline NCP worker integration; no genuine-source or decision-value qualification.']}
 artifacts=[{'id':ref,'bytes':bundle['artifacts'][ref]['text'].encode(),'rightsRef':'fixture:rights'} for ref in refs]
 packet=build_packet(investigation,artifacts,{'fixture:rights':profile},product=product,at=T)
 assert verify_packet(packet)['integrity']=='pass'
 (output/(product+'.json')).write_text(json.dumps(packet,ensure_ascii=False,indent=2)+'\n')
 print(product,execution['status'],result['result_id'])

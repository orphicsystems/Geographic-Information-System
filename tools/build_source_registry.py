"""Carry source candidate links/caveats from the owner's research; grant no rights."""
import json,re,sys,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]);raw=source.read_bytes();text=raw.decode().split('## 3. Source registry and access boundaries',1)[1].split('## 4.',1)[0]
rows=[]
for line in text.splitlines():
    if not line.startswith('| ['):continue
    cells=line.strip('|').split('|')
    links=re.findall(r'\[([^]]+)\]\((https?://[^)]+)\)',cells[0])
    if not links:continue
    rows.append({'id':f'candidate-source:{len(rows)+1:02d}','name':links[0][0],'documentation':[{'title':t,'url':u} for t,u in links],
      'researchColumns':[c.strip() for c in cells[1:]],'qualification':'not-qualified','allowedProducts':[],
      'gates':{a:{'state':'unknown','reviewedTermsRef':None,'reviewer':None,'rightsVersion':None,'reviewedAt':None,'effectiveFrom':None,'expiresAt':None} for a in ['access','retention','transformation','internal-display','redistribution','commercial-use']}})
output={'schema':'wls.candidate-source-registry.v1','researchDigest':'sha256:'+hashlib.sha256(raw).hexdigest(),'sourceFile':source.name,
 'limitations':['Imported research is not fresh access/license qualification.','Ontario 511 needs an authorized key and a ten-per-sixty-second budget.','OpenSky commercial/operational integration disabled pending written license.','Transport Canada weekly rail remains unqualified.','Source permission and third-party communication approval are independent.'], 'candidates':rows}
dest=ROOT/'source-registry/candidates.json';dest.parent.mkdir(exist_ok=True);dest.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
print(len(rows),'candidate reference entries; all gates unknown')

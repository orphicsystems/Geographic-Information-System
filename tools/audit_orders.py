"""Inventory every original task and D1 section; never invent acceptance evidence."""
from collections import Counter
from pathlib import Path
import hashlib,json,re,sys
ROOT=Path(__file__).resolve().parents[1]
ORDERS={'T':'docs/work-order.md','F':'docs/followup/work-order.md','M':'docs/map-workbench/work-order.md','D1':'docs/data-system/design-inputs/WLS-Data-System-Design-D1.md'}
LEDGERS={'T':'docs/task-ledger.json','F':'docs/followup/acceptance.json','M':'docs/map-workbench/acceptance.json'}
def audit(root=ROOT):
    issues=[];orders=[];tasks=[]
    for family,path in ORDERS.items():
        raw=(root/path).read_bytes();text=raw.decode('utf-8')
        orders.append({'family':family,'path':path,'sha256':hashlib.sha256(raw).hexdigest()})
        if family=='D1':
            part='Integration contract';sections=[]
            for n,line in enumerate(text.splitlines(),1):
                if line.startswith('## Part '):part=line[3:]
                if re.match(r'^## [ABC]\. |^### B[1-4]\. |^### [1-8]\. |^#### Deterministic bounded manifest profile',line):
                    sections.append({'heading':line.lstrip('# '),'part':part,'line':n,'status':'open','evidence':'docs/data-system/implementation-status.md','qualification':'Implemented bounded profiles exist; this inventory does not assert section acceptance.'})
            continue
        count={'T':48,'F':24,'M':32}[family];expected={f'{family}{i:02}' for i in range(1,count+1)}
        headings=re.findall(r'^(?:\*\*|### )('+family+r'\d\d) — ([^\n]+)',text,re.M)
        original={key:title.rstrip('*.') for key,title in headings}
        if len(headings)!=count or set(original)!=expected:issues.append(f'{family}: governing-order-membership')
        ledger=json.loads((root/LEDGERS[family]).read_text());rows=ledger['tasks'];ids=[t['task'] for t in rows]
        if len(ids)!=count or set(ids)!=expected:issues.append(f'{family}: ledger-membership')
        for row in rows:
            task=row['task'];evidence=row.get('evidence');status=row.get('status')
            if status not in {'pass','partial','not-run','blocked','not-enabled','fail'}:issues.append(task+': invalid-status')
            if not isinstance(evidence,str) or not (root/evidence).is_file():issues.append(task+': missing-evidence-path')
            tasks.append({'task':task,'title':original.get(task,'UNKNOWN ORIGINAL TASK'),'reportedStatus':status,'wholeTaskClosed':status=='pass','statusScope':ledger.get('scope','Original base task ledger; no derived promotion'),
                          'governingOrder':path,'evidence':evidence,'observed':row.get('workPerformed',row.get('observed','')),'nextAction':row.get('nextAction','Maintain the explicitly bounded follow-up acceptance; base/MapLibre/production acceptance stays separate.')})
    counts={family:dict(Counter(t['reportedStatus'] for t in tasks if t['task'].startswith(family))) for family in LEDGERS}
    return {'schema':'wls.full-order-audit.v1','governingOrders':orders,'tasks':tasks,'d1Sections':sections,'counts':counts,'inventoryIssues':issues,
      'allOrdersComplete':False,'releaseDecision':'no-go','scope':'48 base + 24 follow-up + 32 MapLibre tasks and each normative D1 review section. Reported passes are bounded historical evidence, not a new independent acceptance. File existence verifies traceability only.',
      'remainingInputs':[
       {'criteria':['T09','T19','T20','T21','T22','T23','T24','M21','M28'],'input':'Source-specific reviewed terms/action/admission decisions; authorized 511 key; genuine mapping/decision reviews and source coverage.'},
       {'criteria':['T08','M23','M24'],'input':'Original Globe industrial retained captures; related datum/geometry qualification.'},
       {'criteria':['T28','T29','T30','T31'],'input':'Licensed comparable image pair/masks/preparation lineage, selected offline trained GeoAI constructor/weights/environment, independent grouped labels.'},
       {'criteria':['T34','D1'],'input':'Genuine independently adjudicated 120-question set, matching baseline run receipts and benefit/resource measurements; current evaluator is tooling only.'},
       {'criteria':['T38','T41','T43','T44','T45','T46','T47','T48','M29','M30','M31','M32'],'input':'Qualified production storage/authentication, owner-provisioned wls-private-qualified runner/caches, supported hardware and named assistive-technology observations.'}],
      'continuationRule':'Continue independently buildable engineering. Missing inputs block only their own acceptance; no source/model/benchmark or reviewer evidence may be invented.'}
def write(report,root=ROOT):
    (root/'docs/order-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    lines=['# Complete work-order audit','','The original scope is retained: 48 base tasks, 24 follow-up tasks, 32 MapLibre tasks and the normative D1 design sections. Release remains **NO-GO**. This audit verifies task membership and reference paths; it does not convert code presence into acceptance.','',
           '| Family | Reported statuses |','|---|---|']
    lines += [f'| {family} | '+', '.join(f'{n} {status}' for status,n in counts.items())+' |' for family,counts in report['counts'].items()]
    lines += [f'| D1 | {len(report["d1Sections"])} review sections; whole-design acceptance open |','','Inventory issues: '+(', '.join(report['inventoryIssues']) or 'none')+'.','','## Individual task reconciliation','','| Task | Status in owning ledger | Remaining action | Evidence |','|---|---|---|']
    for t in report['tasks']:
        path=t['evidence'];target=path[5:] if path.startswith('docs/') else '../'+path
        lines.append(f'| {t["task"]} — {t["title"]} | {t["reportedStatus"]} | {t["nextAction"].replace("|","/")} | [retained reference]({target}) |')
    lines += ['','## D1 section coverage','','Every section below remains an open acceptance review unit. Current implementations are bounded subsets described in [implementation status](data-system/implementation-status.md).','']
    lines += [f'- {s["part"]}: {s["heading"]}' for s in report['d1Sections']]
    lines += ['','## Required inputs','','These do not block independent engineering elsewhere.','']
    lines += [f'- {", ".join(i["criteria"])}: {i["input"]}' for i in report['remainingInputs']]
    (root/'docs/order-audit.md').write_text('\n'.join(lines)+'\n')
if __name__=='__main__':
    report=audit();write(report);print(json.dumps({'tasks':len(report['tasks']),'d1Sections':len(report['d1Sections']),'counts':report['counts'],'issues':report['inventoryIssues'],'allOrdersComplete':False}));raise SystemExit(bool(report['inventoryIssues']))

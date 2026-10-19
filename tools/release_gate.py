"""Reconcile current engineering evidence. Never authorizes deployment or sharing."""
import json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.private_package import source_files
from audit_orders import audit
def read(name):
    p=ROOT/name
    return json.loads(p.read_text()) if p.is_file() else None
def reconcile():
    source=read('docs/qualification/source-manifest.json');source_files(ROOT,source);revision=source['revision']
    ledger=read('docs/task-ledger.json');followup=read('docs/followup/acceptance.json')
    gates=[]
    def gate(name,passed,reason):gates.append({'requirement':name,'status':'pass' if passed else 'open','reason':reason})
    tasks=ledger['tasks'];ids={t['task'] for t in tasks}
    gate('T01-T48-membership',len(tasks)==48 and ids=={f'T{i:02}' for i in range(1,49)},'Every original base task must be accounted for exactly once.')
    for t in tasks:gate(t['task'],t['status']=='pass',t['nextAction'] if t['status']!='pass' else t['workPerformed'])
    fs=followup['tasks'] if followup else []
    gate('F01-F24-membership',len(fs)==24 and {t['task'] for t in fs}=={f'F{i:02}' for i in range(1,25)},'Supplemental requirements remain distinct from base task evidence.')
    for t in fs:gate(t['task'],t['status']=='pass',t.get('observed','No completed acceptance evidence.'))
    # Current code/test evidence cannot stand in for adjudicated source/model,
    # assistive-technology, physical-host or production acceptance records.
    order_audit=audit(ROOT)
    gate('complete-order-inventory',not order_audit['inventoryIssues'],'All 104 named tasks and normative D1 sections are retained; reference existence is not acceptance.')
    for t in order_audit['tasks']:
        if t['task'].startswith('M'):gate(t['task'],t['reportedStatus']=='pass',t['nextAction'])
    gate('D1',False,'Eleven bounded tags include native packet mapping, role-qualified validity and retained chronological paths. Offline grouped scoring does not provide genuine adjudications or baseline receipts. General temporal/spatial/model/index, production roles, frontend workflows and the actual 120-question benchmark remain open.')
    for product in ['materials','corridor','procurement']:
        gate('genuine-'+product,False,'No accepted genuine product dossier and named decision evaluation is retained for this criterion; technical fixtures do not qualify it.')
    gate('trained-GeoAI',False,'Licensed comparable image pair, offline weights/constructor/environment and independent grouped labels are not qualified.')
    gate('production-and-hosted-release',False,'Approved production PostgreSQL/PostGIS/authentication, runner, supported hardware and assistive-technology evidence remain unqualified.')
    checks=read('docs/qualification/current/checks.json')
    expected={'framemapper-build','spatial-build','retrieval-build','map-build','python','node','typecheck','rust','native-build'}
    gate('current-local-qualification',bool(checks and checks.get('sourceRevision')==revision and len(checks['checks'])==9 and {r['check'] for r in checks['checks']}==expected and all(r['status']=='pass' and r.get('exitCode')==0 for r in checks['checks'])),'Requires all nine actual local stages against this exact source revision.')
    clean=read('docs/qualification/current/clean-checkout.json')
    gate('offline-reproduction',bool(clean and clean.get('sourceRevision')==revision and clean.get('passed') is True),'A previous source revision cannot qualify this checkout.')
    package=read('docs/qualification/current/private-package.json')
    gate('private-source-package',bool(package and package.get('source_revision')==revision and package.get('status')=='pass'),'Source ZIP integrity is separate from installed-binary portability, licensing acceptance and release.')
    return {'schema':'wls.release-reconciliation.v1','sourceRevision':revision,'releaseDecision':'no-go','gates':gates,
      'scope':'Conservative reconciliation of current open criteria, not a policy waiver or completed release evaluator. Open external criteria are explicit and must be integrated with their actual authority before activation.',
      'publicDeployment':False,'externalDelivery':False}
if __name__=='__main__':
    report=reconcile();out=ROOT/'docs/qualification/current/release-gate.json';out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'releaseDecision':report['releaseDecision'],'open':sum(g['status']=='open' for g in report['gates']),'sourceRevision':report['sourceRevision']}))

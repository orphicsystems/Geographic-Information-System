"""Refresh source identity and performed-work notes without accepting whole tasks."""
import hashlib,json,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
paths=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=ROOT).decode().split('\0')
files=[]
for name in sorted(set(paths)):
    if not name or not (ROOT/name).is_file():continue
    if name.startswith(('adapters/','apps/','contracts/','fixtures/','python/','services/','source-registry/','tests/','tools/','.github/')) or name in {'Cargo.toml','Cargo.lock','package.json','package-lock.json','requirements.lock','requirements.hashed.lock','rust-toolchain.toml','tsconfig.json','.node-version','.python-version'}:
        files.append({'path':name,'sha256':hashlib.sha256((ROOT/name).read_bytes()).hexdigest()})
revision='sha256:'+hashlib.sha256(json.dumps(files,sort_keys=True,separators=(',',':')).encode()).hexdigest()
(ROOT/'docs/qualification/source-manifest.json').write_text(json.dumps({'schema':'wls.implementation-source-manifest.v1','scope':'code, tests, inputs and build configuration; reports excluded','revision':revision,'files':files},indent=2)+'\n')
ledger_path=ROOT/'docs/task-ledger.json';ledger=json.loads(ledger_path.read_text());ledger['revision']=revision
updates={
 'T06':('Atomic disposable retrieval publication retains immutable requests/results; interrupted or missing publications never rerank. Every restart reopens the authorized frozen closure and creates a fresh delivery/access attestation.','Finish full typed query plans, index generations, paging and production roles.'),
 'T15':('Eighteen core operations include a separately named bounded CPU imagery absolute-difference baseline. Eight existing optional scientific operations remain separate; native NCP occurrences and result bytes retain their identities.','Complete selected trained GeoAI and remaining operation families, production roles and unsealed termination handling.'),
 'T28':('Comparability now also binds dimensions and strict digest syntax. Prepared samples, masks, normalization, source metadata and model configuration have distinct immutable bindings. No licensed genuine pair is selected.','Supply a licensed paired investigation, qualified preparation lineage and the selected offline GeoAI model/labels.'),
 'T29':('Existing CPU process host executes the separate non-learned baseline without model imports or downloads; selected GeoAI activation remains blocked.','Qualify the selected GeoAI constructor, exact offline weights/environment and CPU resource behavior.'),
 'T30':('A separately named non-learned baseline executes Ledger-resolved paired artifacts through bounded native NCP and retains masks/scores/provenance. Authored pixel fixtures are not the required selected genuine GeoAI pipeline.','Complete the selected licensed genuine imagery and trained-model pipeline after its prerequisite gates.'),
 'T31':('Independent mask metrics cover baseline mask exclusions and error counts; no valid score is presented as probability or physical uncertainty. Genuine grouped labels and imagery overlay acceptance remain open.','Run independently grouped genuine evaluation and complete the selected imagery overlay/review workflow.'),
 'T36':('Native/browser product-specific reported fields preserve exact numbers, unknowns, directions, clocks and source-language text. Record-to-support graph/table alternatives and existing virtual native results remain linked by domain IDs.','Complete qualified entity/facility/material graphs, concentration/revision charts, product geometry and approved large-data qualification.'),
 'T37':('Browser/native two-revision views pair only exact IDs or explicit predecessors and retain both source anchors. Browser snapshot loading/camera events serialize atomically; save/restore and search walkthroughs pass on technical fixtures.','Complete all genuine product, scenario and imagery comparisons and saved narrative acceptance.'),
 'T38':('Actual Chromium/SwiftShader three-product pointer/keyboard/source-inspection/save/restore walkthrough passes without external requests or HTTP/console failures; DOM accessibility tree and screenshots retained.','Complete genuine product failure matrices, named assistive-technology checks and supported-host acceptance.'),
 'T39':('Browser/native D1 read clients bind purpose/cutoff and never launch analysis. Session-bound artifact reads, current access denial, durable restart without ranking, signed-zero and publication corruption/interruption tests pass.','Finish full typed AST/domain/temporal/spatial/model/index/paging/packet workflows, production authentication and adjudicated retrieval benefit.'),
 'T48':('Private closeout engineering adds retained retrieval publication, linked native/browser search/comparisons and an explicitly separate CPU imagery baseline. Genuine products, selected GeoAI and full D1/release criteria remain unaccepted.','Continue every outstanding T/F/M/D1 criterion; obtain exact source/model/label/hardware inputs without substituting fixtures.')}
for task in ledger['tasks']:
    task['revision']=revision
    if task['task'] in updates:
        task['workPerformed'],task['nextAction']=updates[task['task']]
        task['evidence']='docs/qualification/closeout/report.md'
        # T30 is not promoted to accepted merely because an optional baseline runs.
        if task['task']!='T30':task['status']='partial'
ledger_path.write_text(json.dumps(ledger,indent=2)+'\n')
lines=['# T01–T48 implementation and acceptance ledger','','All 48 tasks remain in scope. Partial checks do not close milestone gates. The separately named imagery baseline does not substitute for selected GeoAI or genuine-source acceptance.','',f'Source/input revision: `{revision}`. Release: **NO-GO**. The full order remains incomplete.','','| Task | Status | Performed work / evidence | Next action |','|---|---|---|---|']
for t in ledger['tasks']:
    e=t['evidence'];e=e[5:] if e.startswith('docs/') else e
    lines.append(f"| {t['task']} — {t['title']} | {t['status']} | {t['workPerformed']} [{t['evidence']}]({e}) | {t['nextAction']} |")
(ROOT/'docs/task-ledger.md').write_text('\n'.join(lines)+'\n')
print(revision,len(files),'source/input files; whole-task statuses preserved')

"""Freeze selected owner-supplied runtimes verbatim; no moving-head downloads."""
from pathlib import Path
import hashlib,json,shutil
ROOT=Path(__file__).resolve().parents[1];REF=ROOT.parent/'references';DEST=ROOT/'adapters/vendor'
selections={
 'ncp':('Notations-Control-Protocol-pinned', ['LICENSE','src/ciw/__init__.py','src/ciw/instruments.py','src/ciw/numerical_contracts.py',
    *['src/ciw/'+x for x in ['adapters/__init__.py','adapters/protocol.py','adapters/registry.py','adapters/oscillator.py',
    'core/__init__.py','core/records.py','core/identities.py','core/covariance.py','operations/__init__.py','operations/registry.py','operations/runner.py','operations/schemas.py']]]),
 'data-intake':('Notations-Data-Intake-pinned', ['LICENSE','daf/__init__.py','daf/_vendor.py',
    *['daf/'+x for x in ['orchestration/__init__.py','orchestration/adapter_registry.py','orchestration/source_registry.py','orchestration/orchestrator.py','orchestration/request.py','orchestration/result.py',
    'catalog/__init__.py','catalog/checkpoint.py','catalog/plan.py','scheduling/__init__.py','scheduling/runner.py']],
    *[str(p.relative_to(REF/'Notations-Data-Intake-pinned')) for p in (REF/'Notations-Data-Intake-pinned/daf/storage').glob('*.py') if p.name not in ['demo.py','class_store.py','classified_pool.py']],
    *[str(p.relative_to(REF/'Notations-Data-Intake-pinned')) for p in (REF/'Notations-Data-Intake-pinned/vendor/scout-retrieval-agent').rglob('*') if p.is_file() and p.suffix=='.py'],
    ]),
 'bench':('Notations-Estimator-Bench-main',['LICENSE',*[str(p.relative_to(REF/'Notations-Estimator-Bench-main')) for p in (REF/'Notations-Estimator-Bench-main/state_estimation_testbed').glob('*.py')], 'tests/test_contracts.py']),
 'recompiler':('Notations-State-Recompiler-main',['LICENSE','src/cbsr/__init__.py','src/cbsr/affine.py','examples/affine_exact.json']),
 'ledger':('Notations-State-Ledger-claude-payload-os-frontend-cm3d22',['src/db/admitRecords.ts','src/db/schema.ts','src/db/recordStorage.ts','src/data-os/local-files.ts','src/domain/admission.ts','src/fixtures/digest.ts']),
}
entries=[]
for component,(directory,paths) in selections.items():
 for relative in paths:
  src=REF/directory/relative;target=DEST/component/relative
  target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,target)
  entries.append({'component':component,'source':str(src.relative_to(REF)),'destination':str(target.relative_to(ROOT)),
                  'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'adaptation':'unmodified source bytes; selected runtime subset'})
(ROOT/'docs/reference-inventory/vendored-runtime.json').write_text(json.dumps(entries,indent=2)+'\n')
print(len(entries),'verbatim runtime sources copied with hashes and original namespaces')

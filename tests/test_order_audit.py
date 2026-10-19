"""The audit must expose missing scope instead of collapsing it into a group badge."""
import importlib.util,json,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('order_audit',ROOT/'tools/audit_orders.py')
audit_module=importlib.util.module_from_spec(spec);spec.loader.exec_module(audit_module)
def copied_inputs(tmp_path):
    for path in [*audit_module.ORDERS.values(),*audit_module.LEDGERS.values()]:
        dst=tmp_path/path;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/path,dst)
    for path in audit_module.LEDGERS.values():
        for task in json.loads((tmp_path/path).read_text())['tasks']:
            file=tmp_path/task['evidence'];file.parent.mkdir(parents=True,exist_ok=True)
            if not file.exists():file.write_text('Synthetic traceability target; not executed qualification.')
    return tmp_path

def test_complete_membership_does_not_promote_whole_order_acceptance():
    report=audit_module.audit()
    assert len(report['tasks'])==104 and len(report['d1Sections'])==32
    assert report['inventoryIssues']==[] and report['allOrdersComplete'] is False
    assert report['releaseDecision']=='no-go'

def test_missing_or_duplicated_map_task_is_visible(tmp_path):
    root=copied_inputs(tmp_path);p=root/audit_module.LEDGERS['M'];data=json.loads(p.read_text())
    data['tasks'][22]=data['tasks'][21];p.write_text(json.dumps(data))
    assert 'M: ledger-membership' in audit_module.audit(root)['inventoryIssues']

def test_missing_original_requirement_or_reference_cannot_pass_inventory(tmp_path):
    root=copied_inputs(tmp_path);p=root/audit_module.ORDERS['M'];p.write_text(p.read_text().replace('### M23 —','### MISSING —'))
    task=json.loads((root/audit_module.LEDGERS['T']).read_text())['tasks'][0]
    (root/task['evidence']).unlink()
    issues=audit_module.audit(root)['inventoryIssues']
    assert 'M: governing-order-membership' in issues and 'T01: missing-evidence-path' in issues

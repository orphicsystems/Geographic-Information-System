"""Product capability metadata, not executable policy or an authorization grant."""
from pathlib import Path
import re
from .codec import native_loads
from .ncp import OPERATIONS

CATALOGUE = Path(__file__).resolve().parents[2] / 'contracts/platform/capabilities.v1.json'


def validate_catalogue(document):
    if type(document) is not dict or set(document) != {'schema', 'authorityOwners', 'capabilities'}:
        raise ValueError('capability-catalogue-fields')
    if document['schema'] != 'wls.capability-catalogue.v1':
        raise ValueError('capability-catalogue-version')
    if document['authorityOwners'] != {'evidence': 'Ledger', 'acquisition': 'Data Intake', 'execution': 'NCP'}:
        raise ValueError('capability-authority-ownership')
    rows = document['capabilities']
    if type(rows) is not list or not 1 <= len(rows) <= 128:
        raise ValueError('capability-count')
    ids, work = set(), set()
    for row in rows:
        if type(row) is not dict or set(row) != {'id', 'workOrderRef', 'title', 'required', 'engineeringState', 'operationRefs', 'dependencyRefs'}:
            raise ValueError('capability-fields')
        if (type(row['id']) is not str or not re.fullmatch(r'wls:capability:x\d{2}', row['id'])
                or type(row['workOrderRef']) is not str or not re.fullmatch(r'X\d{2}', row['workOrderRef'])
                or row['id'].split(':')[-1].upper() != row['workOrderRef']
                or row['id'] in ids or row['workOrderRef'] in work):
            raise ValueError('capability-identity')
        ids.add(row['id']); work.add(row['workOrderRef'])
        if type(row['title']) is not str or not row['title'].strip() or len(row['title'].encode()) > 256:
            raise ValueError('capability-title')
        if row['required'] is not True or type(row['engineeringState']) is not str or row['engineeringState'] not in {'planned', 'partial'}:
            raise ValueError('capability-state')
        ops, deps = row['operationRefs'], row['dependencyRefs']
        if (type(ops) is not list or len(ops) > 16 or any(type(op) is not str or op not in OPERATIONS for op in ops)
                or len(set(ops)) != len(ops) or (row['engineeringState'] == 'planned' and ops)):
            raise ValueError('capability-operation')
        if type(deps) is not list or any(type(d) is not str for d in deps) or len(set(deps)) != len(deps):
            raise ValueError('capability-dependencies')
    edges = {r['workOrderRef']: r['dependencyRefs'] for r in rows}
    seen, active = set(), set()

    def visit(ref):
        if ref not in edges or ref in active:
            raise ValueError('capability-dependency-cycle-or-missing')
        if ref in seen: return
        active.add(ref)
        for dep in edges[ref]: visit(dep)
        active.remove(ref); seen.add(ref)

    for ref in edges: visit(ref)
    return document


def catalogue():
    with CATALOGUE.open('rb') as stream:
        raw = stream.read(131073)
    if len(raw) > 131072:
        raise ValueError('capability-catalogue-size')
    return validate_catalogue(native_loads(raw))

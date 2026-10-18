"""Pure projections over retained records. This module cannot admit or mutate evidence."""
from copy import deepcopy
from .codec import digest
from .validate import instant

MODES = {'system-available-as-of', 'valid-at-system-as-of', 'current-retained'}

def visible(record, cutoff):
    """A derived record is usable only when its entire dependency closure was usable."""
    boundary = instant(cutoff)
    def visit(item, ancestors):
        identity = item['id']
        if identity in ancestors:
            raise ValueError('dependency-cycle')
        available = item.get('availableAt')
        if available is None or instant(available) > boundary:
            return False
        for clock in ('receivedAt', 'admittedAt'):
            if item.get(clock) and instant(item[clock]) > boundary:
                return False
        return all(visit(dep, ancestors | {identity}) for dep in item.get('dependencies', []))
    return visit(record, set())

def as_of(records, cutoff, *, mode='system-available-as-of', effective_at=None):
    if mode not in MODES:
        raise ValueError('unsupported-knowledge-mode')
    if (mode == 'valid-at-system-as-of') != (effective_at is not None):
        raise ValueError('effective-time-scope')
    identities = [r['id'] for r in records]
    if len(set(identities)) != len(identities):
        raise ValueError('duplicate-record-identity')
    eligible = [r for r in records if visible(r, cutoff)]
    if effective_at is not None:
        at = instant(effective_at)
        eligible = [r for r in eligible if r.get('effectiveFrom') and instant(r['effectiveFrom']) <= at
                    and (r.get('effectiveTo') is None or at < instant(r['effectiveTo']))]
    # Never collapse alternatives or discard prior revisions. Status is projected at this cutoff.
    out = deepcopy(sorted(eligible, key=lambda r: (instant(r['availableAt']), r['id'])))
    replacements = {r['supersedes'] for r in out if r.get('supersedes')}
    for row in out:
        if row['id'] in replacements:
            row['projectedStatus'] = 'superseded'
    return {'schema': 'wls.historical-view.v1', 'cutoff': cutoff, 'mode': mode,
            'effectiveAt': effective_at, 'rows': out,
            'projectionId': digest({'records': out, 'cutoff': cutoff, 'mode': mode, 'effectiveAt': effective_at})}

def resolve_candidates(records, cutoff):
    groups = {}
    for row in as_of(records, cutoff)['rows']:
        key = (row['namespace'], row['entityKey'])
        groups.setdefault(key, []).append(row)
    return [{'namespace': key[0], 'entityKey': key[1], 'candidates': rows,
             'resolution': 'conflict' if len({digest(r['value']) for r in rows}) > 1 else 'candidate',
             'canonical': None} for key, rows in sorted(groups.items())]

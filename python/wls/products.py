"""Bounded domain analyses; inputs carry explicit units, vintages and support."""
from difflib import SequenceMatcher
from fractions import Fraction
import math
from .history import as_of
from .codec import digest
from .validate import instant

def exposure(records, cutoff, *, material, classification, period, unit):
    rows = [r for r in as_of(records, cutoff)['rows'] if r.get('material') == material
            and r.get('classification') == classification and r.get('period') == period and r.get('projectedStatus') != 'superseded']
    totals, unresolved = {}, []
    for row in rows:
        if row['unit'] != unit:
            raise ValueError('incompatible-unit')
        if row.get('suppressed') or row.get('region') is None:
            unresolved.append(row['id'])
            continue
        value = row['value']
        if type(value) is not str:
            raise ValueError('exact-decimal-string-required')
        amount = Fraction(value)
        if amount < 0:
            raise ValueError('negative-trade-value')
        totals[row['region']] = totals.get(row['region'], Fraction(0)) + amount
    total = sum(totals.values(), Fraction(0))
    return {'schema': 'wls.material-exposure.v1', 'material': material,
            'classification': classification, 'period': period, 'unit': unit,
            'observedTotal': str(total) if totals else None, 'coverage':'partial' if unresolved and totals else 'unavailable' if not totals else 'observed-selected-scope',
            'denominator': 'sum of unsuppressed selected regional values',
            'regions': [{'region': region, 'value': str(value),
                         'share': str(value / total) if total else None} for region, value in sorted(totals.items())],
            'hhi': str(sum((v/total)**2 for v in totals.values())) if total else None,
            'unresolved': unresolved, 'inputRefs': [r['id'] for r in rows],
            'limitations': ['Aggregate regional trade is not shipment visibility or supplier qualification.',
                            'Suppressed or unresolved coverage is excluded from the observed denominator.']}

def corridor(records, cutoff, *, route_nodes, direction, mode, dispatch_at):
    rows = as_of(records, cutoff, mode='valid-at-system-as-of', effective_at=dispatch_at)['rows']
    superseded = {r['supersedes'] for r in rows if r.get('supersedes')}
    selected = [r for r in rows if set(route_nodes).intersection(r['routeNodes'])
                and r['direction'] in (direction, 'both') and mode in r['modes']]
    return {'schema': 'wls.corridor-evidence.v1', 'cutoff': cutoff, 'dispatchAt': dispatch_at,
            'direction': direction, 'mode': mode, 'events': selected,
            'applicableRefs': [r['id'] for r in selected if r['id'] not in superseded and r.get('effectiveEndKind')!='unknown'],
            'possibleMatchRefs':[r['id'] for r in selected if r['id'] not in superseded and r.get('effectiveEndKind')=='unknown'],
            'limitations': ['Route-node matching uses declared topology, not a geometric clearance assessment.',
                            'Unknown effective ends produce possible context matches, never exact ongoing applicability.']}

def procurement(records, cutoff, *, capabilities):
    rows = as_of(records, cutoff)['rows']
    groups = {}
    for row in rows:
        key = (row['providerId'], row['procedureId'] or '', row['lotId'] or '')
        groups.setdefault(key, []).append(row)
    output = []
    for key, versions in sorted(groups.items()):
        # Revisions must explicitly form one chain; parallel candidates remain unresolved.
        by_id={v['id']:v for v in versions}
        gaps=[v['id'] for v in versions if v.get('supersedes') and v['supersedes'] not in by_id]
        successors={}
        for v in versions:
            if v.get('supersedes'):successors.setdefault(v['supersedes'],[]).append(v['id'])
        predecessors = {v['supersedes'] for v in versions if v.get('supersedes')}
        heads = [v for v in versions if v['id'] not in predecessors]
        visited=set();cursor=heads[0] if len(heads)==1 else None
        while cursor is not None and cursor['id'] not in visited:
            visited.add(cursor['id']);cursor=by_id.get(cursor.get('supersedes'))
        if gaps or len(heads) != 1 or len(visited)!=len(versions) or any(len(s)>1 for s in successors.values()):
            output.append({'identity': list(key), 'status': 'revision-gap' if gaps else 'revision-conflict', 'actionable': False,
                           'versions': versions, 'diff': []})
            continue
        head = heads[0]
        matching = sorted(set(capabilities).intersection(head['capabilities']))
        old = next((v for v in versions if v['id'] == head.get('supersedes')), None)
        changes = []
        if old:
            for field in ('specification', 'deadline', 'status'):
                if old[field] != head[field]:
                    changes.append({'field': field, 'old': old[field], 'new': head[field],
                                    'oldSupport': old['support'], 'newSupport': head['support']})
        output.append({'identity': list(key), 'status': head['status'], 'versions': versions,
                       'actionable': bool(matching) and head['status'] in ('open', 'amended')
                                     and bool(head.get('providerId')) and bool(head.get('procedureId'))
                                     and head.get('lotId') is not None and bool(head.get('specification'))
                                     and head.get('deadline') is not None and instant(head['deadline'])>instant(cutoff),
                       'matchedCapabilities': matching, 'diff': changes,
                       'limitations': ['Capability overlap is not win probability or a bid instruction.']})
    return {'schema': 'wls.procurement-revisions.v1', 'cutoff': cutoff, 'opportunities': output}

def temporal_features(samples, cutoff, *, interval_seconds):
    if not 2 <= len(samples) <= 2048 or not math.isfinite(interval_seconds) or interval_seconds <= 0:
        raise ValueError('sampling-limit')
    raw = as_of(samples, cutoff)['rows']
    if len(raw) != len(samples) or any(r['value'] is None for r in raw):
        raise ValueError('incomplete-or-future-series')
    # Order by event time, never by discovery order. Missingness is never filled with zero.
    raw.sort(key=lambda r: r['eventSeconds'])
    if any(abs((b['eventSeconds']-a['eventSeconds'])-interval_seconds) > 1e-9 for a,b in zip(raw,raw[1:])):
        raise ValueError('irregular-sampling')
    values = [r['value'] for r in raw]
    if any(type(v) not in (int,float) or not math.isfinite(v) for v in values):
        raise ValueError('nonfinite-series')
    n = len(values)
    power = [abs(sum(v * complex(math.cos(-2*math.pi*k*j/n), math.sin(-2*math.pi*k*j/n))
                     for j,v in enumerate(values)))**2/n for k in range(n//2+1)]
    return {'schema':'wls.temporal-features.v1', 'rawDigest':digest(raw), 'inputRefs':[r['id'] for r in raw],
            'power':power, 'frequenciesHz':[k/(n*interval_seconds) for k in range(len(power))],
            'preprocessing':'none', 'missingness':'refuse', 'limitations':['Power similarity does not establish timing, provenance or material identity.']}

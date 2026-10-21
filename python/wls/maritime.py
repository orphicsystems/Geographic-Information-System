"""Owner-prepared AIS geofence visits; not verified port, berth or cargo events.

No acquisition, admission, permission decision or live-stream state is created.
"""
from datetime import datetime
import math
import re
from .codec import digest

OPERATION = 'wls.maritime.port-call-candidates.v1'
TIME = re.compile(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})\Z')


def _fields(value, keys):
    if type(value) is not dict or set(value) != set(keys):
        raise ValueError('maritime-closed-fields')


def _ref(value):
    if (type(value) is not str or not value.strip() or ':' not in value
            or '\0' in value or len(value.encode('utf-8')) > 256):
        raise ValueError('maritime-reference')


def _integer(value, low, high):
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError('maritime-integer-bound')
    if type(value) is float and (not math.isfinite(value) or not value.is_integer()):
        raise ValueError('maritime-integer-bound')
    return int(value)


def _instant(value):
    if type(value) is not str or not TIME.fullmatch(value):
        raise ValueError('maritime-time-profile')
    if not value.endswith('Z') and (int(value[-5:-3]) > 23 or int(value[-2:]) > 59):
        raise ValueError('maritime-time-offset')
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def port_call_candidates(payload):
    _fields(payload, ('schema', 'inputRef', 'cutoff', 'port', 'policy', 'observations'))
    if payload['schema'] != 'wls.maritime.port-call-request.v1':
        raise ValueError('maritime-request-profile')
    _ref(payload['inputRef']); cutoff = _instant(payload['cutoff'])
    port, policy = payload['port'], payload['policy']
    _fields(port, ('id', 'geometryRef', 'boundsE7'))
    _ref(port['id']); _ref(port['geometryRef'])
    box = port['boundsE7']
    if type(box) is not list or len(box) != 4:
        raise ValueError('maritime-bounds')
    west = _integer(box[0], -1800000000, 1800000000)
    south = _integer(box[1], -900000000, 900000000)
    east = _integer(box[2], -1800000000, 1800000000)
    north = _integer(box[3], -900000000, 900000000)
    if west == east or south >= north:
        raise ValueError('maritime-degenerate-bounds')
    _fields(policy, ('id', 'minObservations', 'minDwellSeconds', 'maxGapSeconds'))
    _ref(policy['id'])
    minimum = _integer(policy['minObservations'], 2, 32)
    dwell = _integer(policy['minDwellSeconds'], 0, 604800) * 1000
    max_gap = _integer(policy['maxGapSeconds'], 1, 86400) * 1000
    observations = payload['observations']
    if type(observations) is not list or len(observations) > 128:
        raise ValueError('maritime-observation-limit')
    vessels, identities, eligible, all_vessels = {}, set(), [], set()
    for row in observations:
        _fields(row, ('id', 'sourceRef', 'vesselRef', 'observedAt', 'availableAt', 'positionE7'))
        for key in ('id', 'sourceRef', 'vesselRef'): _ref(row[key])
        if row['id'] in identities:
            raise ValueError('maritime-duplicate-observation')
        identities.add(row['id']); all_vessels.add(row['vesselRef'])
        if len(all_vessels) > 32:
            raise ValueError('maritime-vessel-limit')
        observed, available = _instant(row['observedAt']), _instant(row['availableAt'])
        if available < observed:
            raise ValueError('maritime-clock-order')
        position = row['positionE7']
        if position is not None:
            if type(position) is not list or len(position) != 2:
                raise ValueError('maritime-position')
            position = (_integer(position[0], -1800000000, 1800000000),
                        _integer(position[1], -900000000, 900000000))
        if available > cutoff:
            continue
        eligible.append(row['id']); by_time = vessels.setdefault(row['vesselRef'], {})
        if observed in by_time:
            item = by_time[observed]
            if item['position'] != position:
                raise ValueError('maritime-conflicting-position-at-time')
            item['rows'].append(row)
        else:
            by_time[observed] = {'time': observed, 'position': position, 'rows': [row]}

    def milliseconds(a, b):
        delta = b - a
        return delta.days * 86400000 + delta.seconds * 1000 + delta.microseconds // 1000

    def inside(position):
        lon, lat = position
        longitude = west <= lon <= east if west < east else lon >= west or lon <= east
        return longitude and south <= lat <= north

    def primary(item):
        return min(item['rows'], key=lambda r: r['id'])

    candidates, partial = [], False
    profile_digest = digest({'port': port, 'policy': policy})
    for vessel, by_time in sorted(vessels.items()):
        active, entry, previous = [], None, None

        def close(exit_item, reason):
            nonlocal partial
            if not active:
                return
            if entry is None or exit_item is None:
                partial = True
            span = milliseconds(active[0]['time'], active[-1]['time'])
            if len(active) < minimum or span < dwell:
                return
            first, last = primary(active[0]), primary(active[-1])
            body = {'classification': 'geofence-visit-candidate', 'vesselRef': vessel,
                    'portRef': port['id'], 'geometryRef': port['geometryRef'],
                    'policyRef': policy['id'], 'profileDigest': profile_digest,
                    'firstInside': {'id': first['id'], 'observedAt': first['observedAt']},
                    'lastInside': {'id': last['id'], 'observedAt': last['observedAt']},
                    'insideRefs': [r['id'] for item in active for r in sorted(item['rows'], key=lambda r: r['id'])],
                    'distinctPositionTimes': len(active), 'observedSpanMilliseconds': span,
                    'entryEvidenceRef': primary(entry)['id'] if entry is not None else None,
                    'exitEvidenceRef': primary(exit_item)['id'] if exit_item is not None else None,
                    'leftCensored': entry is None, 'rightCensored': exit_item is None,
                    'closureReason': reason}
            candidates.append({'id': 'wls:maritime-visit:' + digest(body).split(':')[1], **body})

        for _, item in sorted(by_time.items()):
            if previous is not None and milliseconds(previous['time'], item['time']) > max_gap:
                close(None, 'gap'); active, entry, previous = [], None, None
                partial = True
            if item['position'] is None:
                close(None, 'missing-position'); active, entry, previous = [], None, None
                partial = True
                continue
            if inside(item['position']):
                if not active: entry = previous
                active.append(item)
            else:
                close(item, 'outside'); active, entry = [], None
            previous = item
        close(None, 'end-of-window')

    return {'schema': 'wls.maritime.port-call-candidates.v1', 'operation': OPERATION,
            'inputRef': payload['inputRef'], 'cutoff': payload['cutoff'],
            'profileDigest': profile_digest, 'eligibleRefs': sorted(eligible),
            'coverage': 'unavailable' if not eligible else 'partial' if partial else 'observed-selected-scope',
            'candidates': candidates,
            'claims': {'verifiedPortCall': False, 'berthOccupancy': False,
                       'cargoActivity': False, 'completeAISCoverage': False},
            'limitations': ['Geofence visits are candidates, not verified arrivals or port calls.',
                            'Observed inside span is not actual dwell, waiting time or berth occupancy.',
                            'Gaps and missing positions are not interpolated; scope is supplied eligible observations.',
                            'Owner preparation and fresh rights checks are separate; this kernel grants no permission.']}

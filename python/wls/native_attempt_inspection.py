"""Read-only inspection of one fixed native Session source occurrence.

No worker is executed, native record modified or occurrence resealed. Expected
inputs/runtime and original source bytes come from the trusted owner bridge.
The bridge separately proves recovery-artifact membership and current rights."""
from copy import deepcopy
import math

from .codec import SAFE, digest, loads
from .retained_execution import (
    _inspect_occurrence, _validate_native_attempt_runtime,
)
from .retained_spatial import _inspect_spatial_source_bindings

OPERATION = 'wls.geo.inspect-source.v1'
SCHEMA = 'wls.ncp-native-attempt-occurrence.v1'
_JS_WHITESPACE = (
    '\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680'
    '\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a'
    '\u2028\u2029\u202f\u205f\u3000\ufeff'
)
_EXECUTION_FIELDS = {
    'schema', 'execution_id', 'operation_id', 'evidence_id', 'run_id',
    'selection_revision', 'channel', 'interval_s', 'parameters', 'created_at',
    'runtime', 'status', 'result_id', 'record_digest',
}
_WORKER_FIELDS = {
    'status', 'output', 'exitCode', 'elapsedSeconds', 'codeDigest', 'inputDigest',
    'resourcePolicy', 'nativeOutputBytesHex', 'nativeOutputDigest', 'diagnostic',
    'isolation',
}


def _fields(value, names):
    return type(value) is dict and set(value) == set(names)


def _text(value, limit, *, empty=False, nul=False):
    if (type(value) is not str
        or (not empty and not value.strip(_JS_WHITESPACE))
        or (not nul and '\0' in value)):
        return False
    try:
        return len(value.encode('utf-8')) <= limit
    except UnicodeError:
        return False


def _finite(value):
    if type(value) not in (int, float):
        return False
    try:
        number = float(value)
    except OverflowError:
        return False
    return math.isfinite(number) and (not number.is_integer() or abs(number) <= SAFE)


def _coordinate(value):
    return (
        type(value) is list and len(value) == 2 and all(_finite(v) for v in value)
        and -180 <= value[0] <= 180 and -90 <= value[1] <= 90
    )


def validate_native_attempt_point_input(payload, artifact_refs, source_bytes):
    """Check original small Point GeoJSON plus exact caller-owned request refs.

    Deliberately accepts immutable original bytes only, maximum 4096. This check
    must run before constructing either AgentHost or RecoveryStore.
    Strict decoding preserves signed
    zero, refuses duplicate keys/BOM/malformed UTF-8 and uses the WLS depth and
    numeric bounds. The byte digest's Ledger association is checked by the bridge.
    """
    if (type(source_bytes) is not bytes or not 1 <= len(source_bytes) <= 4096
        or not _fields(payload, ('inputRef', 'crs', 'verticalDatum', 'payload'))
        or payload['crs'] != 'EPSG:4326' or payload['verticalDatum'] is not None
        or not _text(payload['inputRef'], 256)
        or type(artifact_refs) is not list or len(artifact_refs) != 2
        or any(not _text(ref, 256) for ref in artifact_refs)
        or len(set(artifact_refs)) != 2 or artifact_refs[1] != payload['inputRef']):
        raise ValueError('native-attempt-point-input')
    parameters = payload['payload']
    if not _fields(parameters, ('source', 'bbox', 'fields')):
        raise ValueError('native-attempt-point-parameters')
    bbox, selected = parameters['bbox'], parameters['fields']
    if (type(bbox) is not list or len(bbox) != 4
        or not _coordinate(bbox[:2]) or not _coordinate(bbox[2:])
        or bbox[1] > bbox[3]
        or type(selected) is not list or not 1 <= len(selected) <= 8
        or any(not _text(key, 32) for key in selected)
        or len(set(selected)) != len(selected)):
        raise ValueError('native-attempt-point-selection')
    # Unlike native_loads, loads preserves a literal JSON -0 as negative zero.
    # Source numeric fields do not require native receipt integer types.
    source = loads(source_bytes)
    if (not _fields(source, ('type', 'features'))
        or source['type'] != 'FeatureCollection'
        or type(source['features']) is not list or len(source['features']) > 16):
        raise ValueError('native-attempt-point-source')
    ids = set()
    for feature in source['features']:
        if (not _fields(feature, ('type', 'id', 'geometry', 'properties'))
            or feature['type'] != 'Feature'
            or not _text(feature['id'], 64) or feature['id'] in ids
            or not _fields(feature['geometry'], ('type', 'coordinates'))
            or feature['geometry']['type'] != 'Point'
            or not _coordinate(feature['geometry']['coordinates'])
            or type(feature['properties']) is not dict
            or len(feature['properties']) > 16):
            raise ValueError('native-attempt-point-feature')
        ids.add(feature['id'])
        for key, value in feature['properties'].items():
            if (not _text(key, 32)
                or not (value is None or type(value) is bool or _finite(value)
                        or _text(value, 64, empty=True, nul=True))):
                raise ValueError('native-attempt-point-property')
    if digest(source) != digest(parameters['source']):
        raise ValueError('native-attempt-point-original-source-binding')


def _expected_point_result(payload):
    source, selected = payload['payload']['source'], payload['payload']['fields']
    west, south, east, north = payload['payload']['bbox']
    features = []
    for feature in source['features']:
        x, y = feature['geometry']['coordinates']
        longitude_matches = west <= x <= east if west <= east else x >= west or x <= east
        if longitude_matches and south <= y <= north:
            features.append({
                'id': feature['id'],
                'geometry': deepcopy(feature['geometry']),
                'properties': {
                    key: deepcopy(feature['properties'][key])
                    for key in selected if key in feature['properties']
                },
            })
    return {
        'format': 'GeoJSON Point subset',
        'boundedBeforeParseBytes': 1048576,
        'features': features,
        'sourceFeatureCount': len(source['features']),
        'returnedFeatureCount': len(features),
    }


def inspect_native_attempt_source_occurrence(
    occurrence, *, expected_payload, expected_refs, expected_runtime, source_bytes
):
    """Return a detached, fully read-validated original Session occurrence.

    This does not establish membership in an AgentHost attempt, graph or recovery
    artifact: the trusted bridge must independently prove those relationships.
    Refusals without a captured runtime cannot qualify for this profile.
    """
    validate_native_attempt_point_input(expected_payload, expected_refs, source_bytes)
    _validate_native_attempt_runtime(expected_runtime, OPERATION)
    if (not _fields(occurrence, ('schema', 'recording', 'execution', 'result', 'disposition'))
        or occurrence['schema'] != SCHEMA
        or type(occurrence['execution']) is not dict):
        raise ValueError('native-attempt-occurrence-contract')
    execution = occurrence['execution']
    execution_fields = _EXECUTION_FIELDS | (
        {'refusal'} if execution.get('status') == 'refused' else set()
    )
    if (set(execution) != execution_fields
        or execution['operation_id'] != OPERATION
        or not _fields(execution['parameters'], ('payload',))
        or digest(execution['parameters']['payload']) != digest(expected_payload)
        or digest(execution['runtime']) != digest(expected_runtime)):
        raise ValueError('native-attempt-execution-binding')
    # Full native and WLS recording/result/resource validation is reused without
    # changing the original wrapper, runtime, filename or digest-bearing records.
    inspected = _inspect_occurrence(
        occurrence, operations=(OPERATION,), schema=SCHEMA,
        _profile='native-attempt-point',
    )
    refs = inspected['recording']['metadata']['provenance']['artifactRefs']
    if digest(refs) != digest(expected_refs):
        raise ValueError('native-attempt-recording-references')
    inspected = _inspect_spatial_source_bindings(inspected)
    result = inspected['result']
    if result is None:
        return inspected
    data = result['data']
    if (not _fields(data, ('worker', 'nativeOutput', 'inputEvidenceId', 'provenanceStatus'))
        or data['inputEvidenceId'] != inspected['recording']['evidence_id']
        or data['provenanceStatus'] != 'caller-bound; Ledger admission is separately required'
        or not _fields(data['worker'], _WORKER_FIELDS)):
        raise ValueError('native-attempt-result-data')
    worker = data['worker']
    if (worker['inputDigest'] != digest({'operation': OPERATION, 'payload': expected_payload})
        or worker['diagnostic'] is not None
        or worker['isolation'] != 'process/resource limits; trusted code only, not an OS network sandbox'):
        raise ValueError('native-attempt-worker-contract')
    native_result = data['nativeOutput']['nativeResult']['result']
    if digest(native_result) != digest(_expected_point_result(expected_payload)):
        raise ValueError('native-attempt-point-exact-selection')
    return inspected

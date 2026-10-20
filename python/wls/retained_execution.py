"""Read validation for the existing three product operation families.

This does not register a new operation, execute a worker or write an occurrence.
The native envelope and WLS recording binding are both checked before projection.
"""
from copy import deepcopy
import hashlib
import json
import math
import re
from .codec import digest, native_loads
from .ncp import domain_recording, reopen

PRODUCT_OPERATIONS = {
    'corridor': 'wls.corridor-evidence.v1',
    'materials': 'wls.material-exposure.v1',
    'procurement': 'wls.procurement-revisions.v1',
}

def inspect_product_occurrence(occurrence):
    return _inspect_occurrence(occurrence, operations=PRODUCT_OPERATIONS.values(),
                               schema='wls.ncp-domain-occurrence.v1')


def inspect_bench_occurrence(occurrence):
    retained = _inspect_occurrence(occurrence,
                                   operations=('bench.evaluate.v1','bench.verify-replay.v1'),
                                   schema='wls.ncp-domain-occurrence.v1')
    operation = retained['execution']['operation_id']
    validate_bench_payload(operation, retained['execution']['parameters']['payload'])
    if operation == 'bench.verify-replay.v1' and retained['result'] is not None:
        from ciw.exchange import _identity, _validator
        from .runtime import ROOT
        output = retained['result']['data']['nativeOutput']
        # Original pinned CIW schema and identity checks, without an operation,
        # file import chosen by the request, or fresh numerical replay.
        validator, _ = _validator(ROOT / 'adapters/vendor/bench')
        validator.validate_verification_artifact(output)
        _identity(output, 'verification_id')
        bundle = retained['execution']['parameters']['payload']['bundle']
        numerical = [check for check in output.get('checks', [])
                     if check.get('name') == 'numerical-replay']
        if (output.get('independent') is not False
            or output.get('outcome') != 'indeterminate'
            or output.get('subject_ref') != bundle.get('bundle_digest')
            or output.get('binding', {}).get('bundle_digest') != bundle.get('bundle_digest')
            or output.get('verifier_ref') != 'set:replay-binding.v1'
            or output.get('created_at') != bundle.get('created_at')
            or len(numerical) != 1 or numerical[0].get('outcome') != 'indeterminate'):
            raise ValueError('retained-bench-replay-authority')
    return retained


def validate_bench_payload(operation, payload):
    """Closed retained profile; original core Bench contracts remain unchanged."""
    if type(payload) is not dict:
        raise ValueError('retained-bench-payload')
    if operation == 'bench.evaluate.v1':
        if (set(payload) != {'samples', 'model_ref'}
            or type(payload['model_ref']) is not str
            or not 1 <= len(payload['model_ref']) <= 256 or '\0' in payload['model_ref']
            or type(payload['samples']) is not list or not 1 <= len(payload['samples']) <= 16):
            raise ValueError('retained-bench-evaluation-fields')
        for sample in payload['samples']:
            if (type(sample) is not dict or 'result' not in sample
                or set(sample) - {'result', 'truth_components', 'truth_frame',
                                 'innovation', 'innovation_covariance'}
                or ('truth_components' in sample) != ('truth_frame' in sample)
                or ('innovation' in sample) != ('innovation_covariance' in sample)):
                raise ValueError('retained-bench-sample-fields')
    elif operation == 'bench.verify-replay.v1':
        if set(payload) != {'bundle'} or type(payload['bundle']) is not dict:
            raise ValueError('retained-bench-binding-only')
    else:
        raise ValueError('retained-bench-operation')
    if len(json.dumps(payload, ensure_ascii=False, allow_nan=False,
                      separators=(',', ':')).encode()) > 131072:
        raise ValueError('retained-bench-payload-budget')


def _validate_native_attempt_runtime(runtime, operation):
    """Closed additive profile; persisted data cannot select providers or code."""
    from .workers import Limits
    names = {'provider', 'codeDigest', 'operationId', 'isolation', 'resourcePolicy',
             'ownerScopeDigest', 'nativeCommit', 'adapterCodeDigest'}
    if (type(runtime) is not dict or set(runtime) != names
        or operation != 'wls.geo.inspect-source.v1'
        or runtime['provider'] not in {'wls.native-attempt-point-4k-worker.v1',
                                       'wls.native-attempt-point-4k-async-worker.v1',
                                       'wls.native-attempt-point-4k-diagnostics-worker.v1'}
        or runtime['operationId'] != operation
        or runtime['isolation'] != 'cpu/subprocess/resource-limits'
        or runtime['nativeCommit'] != '861e29fa8f78e3f953991ca7f5f62790a3088df7'
        or any(type(runtime[key]) is not str or not re.fullmatch(r'sha256:[0-9a-f]{64}', runtime[key])
               for key in ('codeDigest', 'ownerScopeDigest', 'adapterCodeDigest'))):
        raise ValueError('native-attempt-runtime-binding')
    policy = runtime['resourcePolicy']
    if (type(policy) is not dict
        or set(policy) != {'input_bytes', 'output_bytes', 'memory_bytes', 'cpu_seconds', 'wall_seconds'}
        or any(type(policy[key]) is not int
               for key in ('input_bytes', 'output_bytes', 'memory_bytes', 'cpu_seconds'))
        or type(policy['wall_seconds']) not in (int, float)
        or not math.isfinite(policy['wall_seconds'])):
        raise ValueError('native-attempt-resource-policy')
    Limits(**policy)


def _inspect_occurrence(occurrence, *, operations, schema, _profile='legacy'):
    """Shared read validation; only fixed, scoped wrappers select the contract."""
    if _profile not in {'legacy', 'native-attempt-point'}:
        raise ValueError('occurrence-inspector-profile')
    if _profile == 'native-attempt-point' and (
        tuple(operations) != ('wls.geo.inspect-source.v1',)
        or schema != 'wls.ncp-native-attempt-occurrence.v1'
    ):
        raise ValueError('native-attempt-inspector-scope')
    from ciw.instruments import validate_run
    from ciw.core.identities import validate_evidence_identity
    from ciw.operations.runner import validate_execution
    from ciw.operations.schemas import validate_payload, validate_role
    if set(occurrence) != {'schema', 'recording', 'execution', 'result', 'disposition'}:
        raise ValueError('product-occurrence-fields')
    if occurrence['schema'] != schema:
        raise ValueError('product-occurrence-schema')
    run, execution, result = occurrence['recording'], occurrence['execution'], occurrence['result']
    if execution['operation_id'] not in operations:
        raise ValueError('product-operation-scope')
    validate_run(run)
    validate_evidence_identity(run)
    parameters = execution['parameters']
    if set(parameters) != {'payload'} or not isinstance(parameters['payload'], dict):
        raise ValueError('product-parameters-contract')
    provenance = run['metadata']['provenance']
    refs = provenance['artifactRefs']
    if (not isinstance(refs, list) or not 1 <= len(refs) <= 132
        or any(not isinstance(ref, str) or not ref or len(ref) > 256 or '\0' in ref for ref in refs)
        or len(set(refs)) != len(refs)):
        raise ValueError('product-input-references')
    if digest(run) != digest(domain_recording(parameters['payload'], refs, mode='recorded')):
        raise ValueError('product-recording-binding')
    if execution['selection_revision'] != 0 or execution['channel'] != 'event' or execution['interval_s'] != [0, 1]:
        raise ValueError('product-selection-binding')
    runtime = execution.get('runtime')
    if _profile == 'native-attempt-point':
        _validate_native_attempt_runtime(runtime, execution['operation_id'])
    elif runtime is not None and (
        not isinstance(runtime,dict) or set(runtime) != {'provider','codeDigest','operationId','isolation'}
        or runtime['provider'] != 'wls.process-worker.v1'
        or runtime['operationId'] != execution['operation_id']
        or runtime['isolation'] != 'cpu/subprocess/resource-limits'
        or not isinstance(runtime['codeDigest'],str) or not re.fullmatch(r'sha256:[0-9a-f]{64}',runtime['codeDigest'])
    ):
        raise ValueError('product-runtime-binding')
    reopen(execution, result)
    validate_execution(execution, run, 0, {} if result is None else {result['result_id']: result})
    if result is not None:
        if not isinstance(result.get('result_id'), str) or not re.fullmatch(r'result-[0-9a-f]{32}', result['result_id']):
            raise ValueError('product-result-identity')
        for field in ('evidence_id', 'run_id'):
            if result.get(field) != execution[field]:
                raise ValueError('product-result-source-binding')
        recording_file = 'retained://caller-recording'
        if _profile == 'native-attempt-point':
            from ciw.session import _recording_file, _validate_saved_result
            recording_file = _recording_file(run)
            _validate_saved_result(result, run, 0, recording_file)
        if result.get('recording_file') != recording_file:
            raise ValueError('product-result-recording-binding')
        validate_role(execution['operation_id'], result['role'])
        validate_payload(execution['operation_id'], result['data'], run, parameters,
                         {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]})
        worker = result['data']['worker']
        if worker['status'] != 'completed' or worker['codeDigest'] != execution['runtime']['codeDigest']:
            raise ValueError('product-worker-binding')
        encoded = worker.get('nativeOutputBytesHex')
        if not isinstance(encoded, str) or len(encoded) > 2097152 or not re.fullmatch(r'(?:[0-9a-f]{2})*', encoded):
            raise ValueError('product-worker-output-bytes')
        raw = bytes.fromhex(encoded)
        if worker.get('nativeOutputDigest') != 'sha256:'+hashlib.sha256(raw).hexdigest():
            raise ValueError('product-worker-output-digest')
        output = native_loads(raw.decode('utf-8'))
        if digest(output) != digest(worker['output']) or digest(output) != digest(result['data']['nativeOutput']):
            raise ValueError('product-worker-output-binding')
        from .workers import Limits
        policy = worker['resourcePolicy']
        if (not isinstance(policy, dict) or set(policy) != {'input_bytes','output_bytes','memory_bytes','cpu_seconds','wall_seconds'}
            or any(type(policy[k]) is not int for k in ('input_bytes','output_bytes','memory_bytes','cpu_seconds'))
            or type(policy['wall_seconds']) not in (int,float)):
            raise ValueError('product-resource-policy')
        Limits(**policy)
        if _profile == 'native-attempt-point' and digest(policy) != digest(runtime['resourcePolicy']):
            raise ValueError('native-attempt-runtime-resource-binding')
        request = {'operation':execution['operation_id'],'payload':parameters['payload']}
        if len(json.dumps(request,allow_nan=False,ensure_ascii=False).encode())>policy['input_bytes']:
            raise ValueError('product-worker-input-budget')
        if len(raw)>policy['output_bytes']:
            raise ValueError('product-worker-output-budget')
        if (type(worker['exitCode']) is not int or worker['exitCode'] != 0
            or type(worker['elapsedSeconds']) not in (int,float)
            or not math.isfinite(worker['elapsedSeconds']) or worker['elapsedSeconds'] < 0):
            raise ValueError('product-worker-receipt')
    disposition = {
        'worker_cancelled': 'cancelled',
        'worker_time-limited': 'time-limited',
        'worker_failed': 'failed',
    }.get(execution.get('refusal', {}).get('code'), execution['status'])
    if occurrence['disposition'] != disposition:
        raise ValueError('product-disposition-binding')
    return deepcopy(occurrence)

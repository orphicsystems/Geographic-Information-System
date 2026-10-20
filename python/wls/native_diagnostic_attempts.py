"""Fixed diagnostic owner over original native execution and RecoveryStore.

No upstream readers/writers are replaced. A separately validated projection is
used only to reuse v1 graph/workspace checks; the original full checkpoint always
goes to RecoveryStore and AgentHost. Partial diagnostic artifacts remain unbound.
"""
from contextlib import contextmanager
from copy import deepcopy
import re

from .codec import digest, native_loads
from .native_attempts import (
    NativeAttemptOwner, OPERATION, MAX_ATTEMPTS, MAX_ARTIFACT_BYTES,
    _artifact_binding, _bytes_descriptor, _file_bytes, _keys, _fail,
    encode_native_attempt_reply,
)
from .native_async_attempts import ASYNC_REQUIRED_CODE, NativeAsyncAttemptOwner
from .native_worker_diagnostics import (
    PROFILE, PROVIDER, PART_SCHEMA, RECEIPT_SCHEMA, MAX_ARTIFACTS, MAX_ROOT_BYTES,
    prepare_capture, make_receipt, inspect_receipt, wrap_native, unwrap_native,
)

DIAGNOSTIC_REQUIRED_CODE = ASYNC_REQUIRED_CODE | frozenset({
    'wls/native_worker_diagnostics.py', 'wls/native_diagnostic_attempts.py',
    'wls/native_diagnostic_attempt_worker.py',
})
REASON_PREFIX = 'native-diagnostic:'


class CapturingWorker:
    def __init__(self, original, retain):
        self.original, self.retain = original, retain

    @property
    def workers(self):
        return self.original.workers

    @property
    def limits(self):
        return self.original.limits

    def execute(self, operation, payload, cancelled=None):
        from ciw.adapters.protocol import AdapterRefusal
        capture=self.original.execute_diagnostic(operation,payload,cancelled)
        if capture.receipt['status']=='completed':
            return capture.receipt
        binding=self.retain(capture)
        raise AdapterRefusal('worker_'+capture.receipt['status'],
                             'Bounded worker did not complete',
                             reason_code=REASON_PREFIX+binding['artifact_id'])


class NativeDiagnosticAttemptOwner(NativeAsyncAttemptOwner):
    INSTRUMENT_PROFILE = PROFILE
    PROVIDER = PROVIDER
    REPLAY_PROFILE = 'wls.native-replay-point-4k-diagnostics.v1'
    ORIGINAL_RETENTION_PREFIX = 'wls:ncp-diagnostic-attempt:'

    def __init__(self, worker_host, **options):
        self._active_host=None
        self._diagnostic_index={}
        super().__init__(CapturingWorker(worker_host,self._retain_capture),**options)

    @staticmethod
    def _check_code_pins(pins):
        checked=NativeAsyncAttemptOwner._check_code_pins(pins)
        if not DIAGNOSTIC_REQUIRED_CODE <= {pin.name for pin in checked}:
            _fail('native-diagnostic-code-profile-incomplete')
        return checked

    @contextmanager
    def _open_host(self, *, resume):
        if self._active_host is not None:
            _fail('native-diagnostic-owner-busy')
        with super()._open_host(resume=resume) as host:
            self._active_host=host
            try:
                yield host
            finally:
                self._active_host=None

    def _context(self, attempt):
        return {'profile':PROFILE,'attempt':attempt,'operation':OPERATION,
                'ownerScopeDigest':digest(self._scope),'runtimeDigest':digest(self._runtime),
                'inputDigest':digest({'operation':OPERATION,'payload':self._payload}),
                'sourceDigest':self._scope['sourceDigest']}

    def _retain_capture(self, capture):
        self._check_live()
        host=self._active_host;attempt=self._dispatch_attempt
        if (host is None or host._recovery is None or attempt is None
            or not self._claim_emitted or not self._provider_emitted
            or host._attempts.get(attempt,{}).get('state') != 'claimed'):
            _fail('native-diagnostic-unclaimed-capture')
        context=self._context(attempt)
        parts=prepare_capture(capture,context=context,runtime=self._runtime)
        bindings=[]
        for value in parts:
            bindings.append(self._retain_value(host,value,context))
        receipt=make_receipt(capture,context=context,runtime=self._runtime,retained_parts=bindings)
        return self._retain_value(host,receipt,context)

    def _retain_value(self, host, value, context):
        from ciw.agent_api import encode
        self._check_live()
        wrapped=wrap_native(value,context=context,runtime=self._runtime)
        raw=encode(wrapped)
        if (len(raw)>MAX_ARTIFACT_BYTES or len(host._artifacts)>=MAX_ARTIFACTS
            or host._bytes+len(raw)>MAX_ROOT_BYTES):
            _fail('native-diagnostic-retention-budget')
        # Original native binding, file creation, _put and checkpoint. A failed
        # checkpoint is not retried here and must never produce an outcome link.
        return host._retain(wrapped)

    @staticmethod
    def _preflight_snapshot(store):
        store.check_current()
        sealed=native_loads(_file_bytes(store.root/'checkpoint.json',MAX_ARTIFACT_BYTES).decode())
        _keys(sealed,{'state','sha256'},'native-checkpoint-preflight-fields')
        state=sealed['state']
        if type(state) is not dict:
            _fail('native-checkpoint-preflight-state')
        index,attempts=state.get('artifacts'),state.get('attempts')
        if (type(index) is not dict or not 2<=len(index)<=MAX_ARTIFACTS
            or type(attempts) is not dict or len(attempts)>MAX_ATTEMPTS
            or any(type(key) is not str or not re.fullmatch(r'a-[0-9a-f]{64}',key)
                   or type(size) is not int or not 1<=size<=MAX_ARTIFACT_BYTES
                   for key,size in index.items())
            or sum(index.values())>MAX_ROOT_BYTES):
            _fail('native-checkpoint-preflight-budget')
        return digest(state)

    def _validate_snapshot(self, state, artifacts):
        _keys(state,{'schema','policy','aliases','artifacts','generated','domains','attempts'},
              'native-state-fields')
        if (type(state['attempts']) is not dict or type(state['generated']) is not list
            or len(set(state['generated']))!=len(state['generated'])
            or set(state['generated'])!=set(artifacts)-set(self._aliases.values())
            or len(artifacts)>MAX_ARTIFACTS or sum(map(len,artifacts.values()))>MAX_ROOT_BYTES):
            _fail('native-diagnostic-state-budget')
        extra={};by_attempt={}
        for key,raw in artifacts.items():
            if len(raw)>MAX_ARTIFACT_BYTES:
                _fail('native-artifact-bound')
            wrapped=native_loads(raw.decode())
            if type(wrapped) is not dict:
                _fail('native-artifact-profile')
            if wrapped.get('schema')!='ciw.artifact.v1':
                continue
            attempt=wrapped.get('experiment_id')
            if type(attempt) is not str or attempt not in state['attempts']:
                _fail('native-diagnostic-orphan-attempt')
            value=unwrap_native(wrapped,context=self._context(attempt),runtime=self._runtime)
            if key!=_artifact_binding(raw,wrapped)['artifact_id']:
                _fail('native-diagnostic-artifact-id')
            extra[key]=value
            by_attempt.setdefault(attempt,{})[key]=value
        # Validation-only view: never written or supplied to an original native
        # authority. Every removed native artifact is independently checked above
        # and cross-bound below; v1 remains strict for its original schemas.
        core={k:v for k,v in artifacts.items() if k not in extra}
        validation=deepcopy(state)
        validation['artifacts']={k:v for k,v in state['artifacts'].items() if k not in extra}
        validation['generated']=[k for k in state['generated'] if k not in extra]
        NativeAttemptOwner._validate_snapshot(self,validation,core)
        index={}
        for attempt,item in state['attempts'].items():
            group=by_attempt.get(attempt,{})
            parts={k:v for k,v in group.items() if v['schema']==PART_SCHEMA}
            receipts={k:v for k,v in group.items() if v['schema']==RECEIPT_SCHEMA}
            if (len(parts)>4 or len(receipts)>1
                or len({(p['stream'],p['index']) for p in parts.values()})!=len(parts)):
                _fail('native-diagnostic-attempt-membership')
            for receipt in receipts.values():
                inspect_receipt(receipt,context=self._context(attempt),runtime=self._runtime,
                                resolve_part=lambda k:artifacts[k] if k in parts else _fail('native-diagnostic-part-outside-attempt'))
                declared={b['artifact_id'] for stream in receipt['streams'].values() for b in stream['parts']}
                if declared!=set(parts):
                    _fail('native-diagnostic-undeclared-part')
            execution=None
            response=item['response']
            if item['state']=='finished' and response['status'] in {'completed','incomplete'}:
                graph=native_loads(artifacts[response['artifacts']['graph-run']['artifact_id']].decode())
                execution,_=self._graph_occurrence(graph)
            refusal={} if execution is None else execution.get('refusal',{})
            reason=refusal.get('reason_code','')
            if type(reason) is str and reason.startswith(REASON_PREFIX):
                key=reason[len(REASON_PREFIX):]
                if key not in receipts:
                    _fail('native-diagnostic-terminal-receipt')
                receipt=receipts[key]
                if (execution['status']!='refused' or execution['result_id'] is not None
                    or refusal['code']!='worker_'+receipt['worker']['status']):
                    _fail('native-diagnostic-terminal-status')
                index[attempt]={
                    'state':'bound','receipt':_artifact_binding(artifacts[key],native_loads(artifacts[key].decode())),
                    'workerStatus':receipt['worker']['status'],'exitCode':receipt['worker']['exitCode'],
                    'elapsedSeconds':receipt['worker']['elapsedSeconds'],
                    'streams':deepcopy(receipt['streams']),
                    'executionId':execution['execution_id'],
                }
            elif group:
                index[attempt]={'state':'unbound','partCount':len(parts),'receiptCount':len(receipts),
                                'reason':'No original terminal execution binds this capture; outcome is not established.'}
            else:
                index[attempt]={'state':'unavailable','reason':'No retained failed-worker capture for this attempt.'}
        self._diagnostic_index=index

    def _readback(self, attempt, *, reused):
        value=super()._readback(attempt,reused=reused)
        value['schema']='wls.native-diagnostic-attempt-readback.v1'
        value['diagnostics']=deepcopy(self._diagnostic_index[attempt])
        encode_native_attempt_reply(value)
        self._check_live()
        return value

    def read_artifact(self, attempt, artifact_id):
        """Bound diagnostic artifact bytes only, under native lock and fresh permit."""
        self._check_live()
        state,artifacts,_=self._snapshot()
        if type(attempt) is not str or attempt not in state['attempts']:
            _fail('native-attempt-not-found')
        info=self._diagnostic_index[attempt]
        if info['state']!='bound':
            _fail('native-diagnostic-unbound-read')
        allowed={info['receipt']['artifact_id']} | {
            b['artifact_id'] for stream in info['streams'].values() for b in stream['parts']}
        if type(artifact_id) is not str or artifact_id not in allowed:
            _fail('native-diagnostic-artifact-scope')
        raw=artifacts[artifact_id]
        reply={'schema':'wls.native-diagnostic-artifact.v1','attempt':attempt,
               'ownerScopeDigest':digest(self._scope),'runtime':deepcopy(self._runtime),
               'executionId':info['executionId'],'receipt':deepcopy(info['receipt']),
               'artifact':{'binding':_artifact_binding(raw,native_loads(raw.decode())),
                           **_bytes_descriptor(raw)}}
        encode_native_attempt_reply(reply)
        self._check_live()
        return reply

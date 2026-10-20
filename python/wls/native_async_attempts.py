"""Owned lifecycle observers; original AgentHost methods retain authority.

No upstream source is changed. The only native override observes a successfully
saved checkpoint; it never writes one. Runtime use requires the separate fixed asynchronous bootstrap profile.
"""
from copy import deepcopy

from .codec import digest, native_loads
from .native_attempts import (
    NativeAttemptOwner, OPERATION, MAX_ATTEMPTS, _REQUIRED_CODE, _artifact_binding,
    _bytes_descriptor, _file_bytes, _hash, _keys, _same, _safe_root, _fail,
)

ASYNC_REQUIRED_CODE = _REQUIRED_CODE | frozenset({
    'wls/native_async_attempts.py', 'wls/native_async_attempt_worker.py',
})
ASYNC_PROFILE = 'wls.native-attempt-point-4k-async.v1'
ASYNC_PROVIDER = 'wls.native-attempt-point-4k-async-worker.v1'
MAX_CLAIM_BYTES = 65536
MAX_POLICY_BYTES = 16384


def observable_host_type():
    # The fixed CLI inserts only the pinned native root after bootstrap checks.
    # Importing this owned module alone never imports or constructs a native host.
    from ciw.agent_api import AgentHost

    class ObservableAgentHost(AgentHost):
        def __init__(self, *args, checkpoint_observer, **kwargs):
            self._wls_checkpoint_observer = checkpoint_observer
            super().__init__(*args, **kwargs)

        def _checkpoint(self):
            # Original native persistence MUST finish before any observation.
            # An observer failure propagates; a durable claim is never rolled back.
            super()._checkpoint()
            self._wls_checkpoint_observer(self)

    return ObservableAgentHost


class ObservedWorker:
    """Refusal-only event tap over the SAME trusted WorkerHost, not an executor."""
    def __init__(self, original, observer):
        self._original, self._observer = original, observer

    @property
    def workers(self):
        return self._original.workers

    @property
    def limits(self):
        # Never cache policy: mutation must remain visible to frozen-runtime checks.
        return self._original.limits

    def execute(self, operation, payload, cancelled=None):
        self._observer(operation, payload)
        return self._original.execute(operation, payload, cancelled)


class NativeAsyncAttemptOwner(NativeAttemptOwner):
    """Synchronous main-thread execution with original native lifecycle frames.

    Asynchrony belongs to the owning Node process. No Python worker thread,
    alternate journal, scheduler or replacement execute/replay implementation.
    """
    INSTRUMENT_PROFILE = ASYNC_PROFILE
    PROVIDER = ASYNC_PROVIDER

    def __init__(self, worker_host, *, emit, **options):
        if not callable(emit):
            _fail('native-async-emitter-required')
        self._emit = emit
        self._dispatch_attempt = None
        self._claim_emitted = False
        self._provider_emitted = False
        self._claim_digest = None
        super().__init__(ObservedWorker(worker_host, self._provider_dispatch), **options)

    @staticmethod
    def _check_code_pins(pins):
        checked = NativeAttemptOwner._check_code_pins(pins)
        if not ASYNC_REQUIRED_CODE <= {pin.name for pin in checked}:
            _fail('native-async-code-profile-incomplete')
        return checked

    def _open_host(self, *, resume):
        return observable_host_type()(
            registry=self._registry, inputs=deepcopy(self._inputs),
            output_dir=self._root, resume=resume, allow_operations=(OPERATION,),
            candidate_domains={}, comparisons={}, check_suites={},
            max_executions=MAX_ATTEMPTS, max_nodes=1,
            checkpoint_observer=self._native_checkpoint,
        )

    def _native_checkpoint(self, host):
        attempt = self._dispatch_attempt
        if attempt is None or self._claim_emitted:
            return
        # This is the same lifetime-locked native store, not a second writer.
        store = host._recovery
        if store is None:
            _fail('native-async-recovery-required')
        expected_state = self._preflight_snapshot(store)
        state, artifacts = store.load()
        if digest(state) != expected_state:
            _fail('native-async-checkpoint-changed')
        self._validate_snapshot(state, artifacts)
        item = state['attempts'].get(attempt)
        if item is None:
            return
        if item['state'] != 'claimed':
            _fail('native-async-first-observation-not-claim')
        checkpoint = _file_bytes(store.root / 'checkpoint.json', MAX_CLAIM_BYTES)
        sealed = native_loads(checkpoint.decode('utf-8'))
        _keys(sealed, {'state', 'sha256'}, 'native-async-checkpoint-fields')
        if digest(sealed['state']) != expected_state:
            _fail('native-async-claim-bytes-changed')
        # Original native policy bytes, not a JS/Python reconstruction of an artifact.
        policy = host._policy_bytes
        if (type(policy) is not bytes or not 1 <= len(policy) <= MAX_POLICY_BYTES
                or _hash(policy) != self._policy_digest
                or not _same(native_loads(policy.decode('utf-8')), self._policy)):
            _fail('native-async-original-policy-binding')
        self._checked_runtime()
        _safe_root(self._root, self._root_identity)
        self._authorization()
        store.check_current()
        frame = {
            'schema': 'wls.native-attempt-accepted.v1',
            'attempt': attempt, 'nativeState': 'claimed',
            'nativeResponse': deepcopy(item['response']),
            'hostPolicyDigest': self._policy_digest,
            'ownerScopeDigest': digest(self._scope),
            'runtime': deepcopy(self._runtime),
            'checkpointFile': _bytes_descriptor(checkpoint),
            'nativePolicyFile': _bytes_descriptor(policy),
            'inputs': {
                alias: _artifact_binding(raw, native_loads(raw.decode('utf-8')))
                for alias, raw in self._inputs.items()
            },
        }
        # A failed write prevents provider dispatch but preserves the native claim.
        self._emit(frame)
        self._check_live()
        self._claim_digest = frame['checkpointFile']['sha256']
        self._claim_emitted = True

    def _provider_dispatch(self, operation, payload):
        self._check_live()
        if (not self._claim_emitted or self._provider_emitted
                or self._dispatch_attempt is None or operation != OPERATION
                or not _same(payload, {'operation': OPERATION, 'payload': self._payload})):
            _fail('native-async-unclaimed-provider-dispatch')
        self._checked_runtime()
        self._authorization()
        self._emit({
            'schema': 'wls.native-attempt-provider-dispatch.v1',
            'attempt': self._dispatch_attempt, 'operation': OPERATION,
            'hostPolicyDigest': self._policy_digest,
            'ownerScopeDigest': digest(self._scope),
            'acceptedCheckpointDigest': self._claim_digest,
        })
        self._check_live()
        self._provider_emitted = True

    def execute(self, attempt):
        if self._dispatch_attempt is not None:
            _fail('native-async-owner-busy')
        self._dispatch_attempt = attempt
        self._claim_emitted = self._provider_emitted = False
        self._claim_digest = None
        try:
            return super().execute(attempt)
        finally:
            self._dispatch_attempt = None

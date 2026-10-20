"""Owner-only synchronous bridge to pinned NCP accepted attempts.

Native RecoveryStore remains the durable retry/recovery authority. Original
artifacts are validated without a replacement execution journal."""
from __future__ import annotations

import base64
from copy import deepcopy
from dataclasses import asdict, dataclass
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
import threading
import time

from .codec import digest, native_loads
from .ncp import domain_recording, register
from .retained_execution import _validate_native_attempt_runtime
from .native_attempt_inspection import (
    inspect_native_attempt_source_occurrence,
    validate_native_attempt_point_input,
)

NATIVE_COMMIT = "861e29fa8f78e3f953991ca7f5f62790a3088df7"
OPERATION = "wls.geo.inspect-source.v1"
PROFILE = "wls.native-attempt-point-4k.v1"
MAX_SOURCE_BYTES = 4096
MAX_ATTEMPTS = 8
MAX_ARTIFACT_BYTES = 1_048_576
MAX_REPLY_BYTES = 1_048_576
MAX_RETAINED_BYTES = 8 * 1_048_576
MAX_CODE_BYTES = 4 * 1_048_576
_HASH = re.compile(r"sha256:[0-9a-f]{64}\Z")
_ATTEMPT = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,79}\Z")
_SESSION = re.compile(r"session-[0-9a-f]{32}\Z")
_SCOPE_FIELDS = {
    "inputRef", "sourceRef", "sourceDigest", "product", "purpose", "cutoff",
    "inputClosureDigest",
}
_NATIVE_MODULES = (
    "__init__", "adapters/__init__", "adapters/covariance_records",
    "adapters/oscillator", "adapters/protocol", "adapters/registry",
    "adapters/subprocess", "agent_api", "agent_recovery", "agent_tools",
    "atmosphere_comparison_contract", "atmosphere_comparison_workflow",
    "atmosphere_contract", "atmosphere_moist_contract", "atmosphere_workflow",
    "calibration_status", "candidate_evidence", "check_suite", "control_checks",
    "control_contracts", "control_plane", "core/__init__", "core/covariance",
    "core/identities", "core/records", "correction_journal", "covariance_workflow",
    "data_compute_bridge", "data_manufacturing_bridge", "data_rank_bridge",
    "data_runtime", "data_sources", "data_workflow", "dependency_graph",
    "exchange", "filesystem_paths", "fluid_contract", "fluid_workflow",
    "gltf_reference", "gltf_reference_runtime", "hoomd_contract",
    "hoomd_workflow", "impact_workflow", "instruments", "investigation",
    "irrigation_contract", "irrigation_workflow", "leakage_workflow",
    "legibility", "legibility_runtime", "legibility_workflow",
    "manufacturing_contracts", "numerical_contracts", "numerical_runtime",
    "numerical_workflow", "operations/__init__", "operations/registry",
    "operations/runner", "operations/schemas", "polymer_contract",
    "polymer_workflow", "procedural_workflow", "product_study",
    "product_study_workflow", "session", "system_runtime", "system_workflow",
    "telemetry", "temperature_contract", "temperature_workflow",
    "weather_contract", "weather_workflow", "workbench",
)
_REQUIRED_CODE = frozenset(
    ["ncp/src/ciw/" + name + ".py" for name in _NATIVE_MODULES]
    + ["wls/" + name + ".py" for name in (
        "native_attempts", "native_attempt_inspection", "codec", "ncp",
        "native_attempt_worker",
        "retained_execution", "retained_spatial", "workers", "process_ownership",
        "runtime", "spatial", "instrument_worker",
    )]
)


class NativeAttemptError(ValueError):
    """Owner profile refusal; does not rewrite a native outcome."""


@dataclass(frozen=True)
class CodePin:
    # Constructed only by trusted bootstrap, never deserialized from a request.
    name: str
    path: Path
    sha256: str


def _fail(code):
    raise NativeAttemptError(code)


def _keys(value, expected, code):
    if type(value) is not dict or set(value) != set(expected):
        _fail(code)


def _hash(raw):
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def _same(left, right):
    # Unlike Python ==, this distinguishes retained negative zero.
    return digest(left) == digest(right)


def _text(value, maximum=256):
    return (type(value) is str and bool(value.strip()) and "\0" not in value
            and len(value.encode("utf-8")) <= maximum)


def _safe_root(root, identity=None):
    if not root.is_absolute() or any(path.is_symlink() for path in (root, *root.parents)):
        _fail("native-root-symlink")
    info = root.stat()
    if not stat.S_ISDIR(info.st_mode):
        _fail("native-root-directory")
    current = (info.st_dev, info.st_ino)
    if identity is not None and current != identity:
        _fail("native-root-replaced")
    return current


def _file_bytes(path, maximum):
    # Native output filenames are fixed by this adapter or native identifiers.
    # O_NOFOLLOW protects the final component; caller checks parent directories.
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        before = os.fstat(descriptor)
        if not stat.S_ISREG(before.st_mode) or not 0 < before.st_size <= maximum:
            _fail("native-file-bound")
        chunks, size = [], 0
        while size <= maximum:
            chunk = os.read(descriptor, min(65_536, maximum + 1 - size))
            if not chunk:
                break
            chunks.append(chunk)
            size += len(chunk)
        after = os.fstat(descriptor)
        if (size != before.st_size or size > maximum
                or (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns)
                != (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns)):
            _fail("native-file-changed")
        return b"".join(chunks)
    finally:
        os.close(descriptor)


def _binary_hash(path):
    """Bound hashing independently of the much smaller Python source budget."""
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        before = os.fstat(descriptor)
        if not stat.S_ISREG(before.st_mode) or not 0 < before.st_size <= 128 * 1_048_576:
            _fail("native-spatial-binary-bound")
        hashed, size = hashlib.sha256(), 0
        while size <= 128 * 1_048_576:
            chunk = os.read(descriptor, 65_536)
            if not chunk:
                break
            size += len(chunk)
            hashed.update(chunk)
        after = os.fstat(descriptor)
        if (size != before.st_size
                or (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns)
                != (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns)):
            _fail("native-spatial-binary-changed")
        return "sha256:" + hashed.hexdigest()
    finally:
        os.close(descriptor)


def _bytes_descriptor(raw):
    return {
        "sha256": _hash(raw),
        "sizeBytes": len(raw),
        "bytesBase64": base64.b64encode(raw).decode("ascii"),
    }


def encode_native_attempt_reply(value):
    """WLS transport encoding, distinct from native artifact serialization.

    Native encode enforces a 65,536-character per-string artifact rule, which
    cannot encode a whole larger original artifact's base64 delivery field.
    This bounded WLS envelope carries those unchanged native bytes.
    """
    raw = json.dumps(value, ensure_ascii=False, allow_nan=False,
                     separators=(",", ":")).encode("utf-8")
    if len(raw) > MAX_REPLY_BYTES:
        _fail("native-readback-wire-bound")
    return raw


def _artifact_binding(raw, value):
    return {
        "artifact_id": "a-" + hashlib.sha256(raw).hexdigest(),
        "sha256": _hash(raw),
        "schema": value.get("schema", "workspace" if "workspace_version" in value else "run.v1"),
        "size_bytes": len(raw),
    }


class NativeAttemptOwner:
    """Synchronous owner-only API; a call never resumes unfinished provider work.

    One instance is called only on its construction thread. WorkerHost uses
    preexec_fn, so this class must not be dispatched through a Python thread pool.
    JS supplies fresh authorized Ledger bindings to a fixed bootstrap; this
    adapter does not treat its constructor inputs as rights grants.
    """

    INSTRUMENT_PROFILE = PROFILE
    PROVIDER = "wls.native-attempt-point-4k-worker.v1"

    def __init__(self, worker_host, *, payload, artifact_refs, source_bytes,
                 owner_scope, output_root, code_pins, authorization_valid_until,
                 cancelled=None, resume=False):
        if sys.platform != "linux" or not hasattr(os, "O_NOFOLLOW"):
            _fail("native-owner-platform")
        if threading.current_thread() is not threading.main_thread():
            _fail("native-owner-main-thread")
        if type(resume) is not bool:
            _fail("native-resume-type")
        if (type(authorization_valid_until) not in (int, float)
                or not 0 < authorization_valid_until <= 9_007_199_254_740_991):
            _fail("native-authorization-horizon")
        if type(source_bytes) is not bytes or not 1 <= len(source_bytes) <= MAX_SOURCE_BYTES:
            _fail("native-attempt-source-4k-bound")
        self._thread = threading.get_ident()
        self._retired = False
        self._closed = False
        self._root = Path(output_root).absolute()
        self._root_identity = None
        self._worker_host = worker_host
        self._valid_until = authorization_valid_until
        self._cancelled = cancelled
        self._payload = deepcopy(payload)
        self._refs = deepcopy(artifact_refs)
        self._source_bytes = source_bytes
        self._scope = deepcopy(owner_scope)
        self._code_pins = self._check_code_pins(code_pins)
        self._code_identity = digest({
            "schema": "wls.native-attempt-code-profile.v1",
            "nativeCommit": NATIVE_COMMIT,
            "files": [{"name": pin.name, "sha256": pin.sha256} for pin in self._code_pins],
        })
        self._check_scope()
        # Refuse before constructing either native authority or accepting an
        # attempt. The existing synchronous source profile keeps its 32 KiB cap.
        validate_native_attempt_point_input(self._payload, self._refs, source_bytes)
        self._verify_code()
        # runtime.host includes this exact binary in the outer worker's code
        # identity and code_files. Require that binding rather than its optional
        # discovery behavior; a source-inspection owner always needs the binary.
        from .runtime import ROOT
        self._spatial_binary = ROOT / "target/debug/wls-geospatial-worker"
        binary_pins = [expected for path, expected in worker_host.workers[OPERATION].code_files
                       if Path(path) == self._spatial_binary]
        if (len(binary_pins) != 1 or not _HASH.fullmatch(binary_pins[0])
                or _binary_hash(self._spatial_binary) != binary_pins[0]):
            _fail("native-spatial-binary-pin")
        self._spatial_code_digest = binary_pins[0]

        from ciw.agent_api import AgentHost, encode
        from ciw.adapters.protocol import InstrumentManifest
        from ciw.control_plane import CapabilityRegistry, experiment
        from ciw.operations.registry import Operation

        # The broad WLS registry supplies the already qualified binding/schema,
        # but only this one Operation enters the executing native registry.
        operation = register(worker_host, cancelled=cancelled).get(OPERATION)
        self._base_operation = operation
        self._runtime = self._current_runtime()
        _validate_native_attempt_runtime(self._runtime, OPERATION)
        def execute_scoped(run, parameters):
            self._authorization()
            if self._cancelled is not None and self._cancelled.is_set():
                from ciw.adapters.protocol import AdapterRefusal
                raise AdapterRefusal("worker_cancelled", "Native request cancelled before provider dispatch")
            return operation.execute(run, parameters)
        scoped = Operation(OPERATION, "backend", execute_scoped, self._checked_runtime)
        self._registry = CapabilityRegistry()
        self._registry.advertise(
            InstrumentManifest(
                self.INSTRUMENT_PROFILE, role="backend",
                inputs=("run.v1",), outputs=("ciw.operation-result.v1",),
                supported_operations=(OPERATION,),
            ),
            runtime=self._runtime,
            capabilities={OPERATION: ["retained-point-source-inspection"]},
        )
        self._registry.bind(scoped)
        self._run = domain_recording(self._payload, self._refs, mode="recorded")
        self._graph = experiment(
            "wls-point-inspection", model_id=self.INSTRUMENT_PROFILE,
            nodes=[{
                "node_id": "inspect", "operation_id": OPERATION,
                "parameters": {"payload": self._payload}, "inputs": {}, "depends_on": [],
            }],
            parameters={}, parent_checkpoint=None,
        )
        self._inputs = {"source": encode(self._run), "inspection": encode(self._graph)}
        if any(len(raw) > 131_072 for raw in self._inputs.values()):
            _fail("native-input-wire-bound")
        self._aliases = {name: "a-" + hashlib.sha256(raw).hexdigest()
                         for name, raw in self._inputs.items()}
        self._policy = {
            "catalog": self._registry.catalog(),
            "allowed_operations": [OPERATION], "candidate_domains": {},
            "comparison_policies": {}, "check_suites": {},
            "max_executions": MAX_ATTEMPTS, "max_nodes": 1,
        }
        self._policy_digest = _hash(encode(self._policy))
        try:
            if resume:
                self._root_identity = _safe_root(self._root)
                # Scope/bounds guard precedes AgentHost's broader native readers.
                self._snapshot()
            elif any(path.is_symlink() for path in (self._root, *self._root.parents)):
                _fail("native-root-symlink")
            self._authorization()
            with self._open_host(resume=resume) as host:
                self._root_identity = _safe_root(self._root, self._root_identity)
                caps = host.call("net_capabilities", {})
                if caps["host_policy_sha256"] != self._policy_digest:
                    _fail("native-host-policy")
            self._snapshot()
        except BaseException:
            self._retired = True
            raise

    @staticmethod
    def _check_code_pins(pins):
        if (type(pins) is not tuple or not 1 <= len(pins) <= 128
                or any(type(pin) is not CodePin for pin in pins)):
            _fail("native-code-pins")
        names = [pin.name for pin in pins]
        if (len(set(names)) != len(names) or not _REQUIRED_CODE <= set(names)
                or any(not _text(pin.name, 256) or not _HASH.fullmatch(pin.sha256)
                       or not pin.path.is_absolute() for pin in pins)):
            _fail("native-code-pin-scope")
        return tuple(sorted(pins, key=lambda pin: pin.name))

    def _verify_code(self):
        total = 0
        for pin in self._code_pins:
            raw = _file_bytes(pin.path, MAX_CODE_BYTES - total)
            total += len(raw)
            if total > MAX_CODE_BYTES or _hash(raw) != pin.sha256:
                _fail("native-code-pin-changed")

    def _check_scope(self):
        _keys(self._scope, _SCOPE_FIELDS, "native-owner-scope")
        if (not _text(self._scope["inputRef"]) or not _text(self._scope["sourceRef"])
                or self._scope["inputRef"] == self._scope["sourceRef"]
                or self._refs != [self._scope["inputRef"], self._scope["sourceRef"]]
                or self._scope["product"] not in {"materials", "corridor", "procurement"}
                or not _text(self._scope["purpose"])
                or not _HASH.fullmatch(self._scope["inputClosureDigest"])
                or type(self._source_bytes) is not bytes
                or self._scope["sourceDigest"] != _hash(self._source_bytes)
                or not _text(self._scope["cutoff"], 64)):
            _fail("native-owner-scope-binding")
        stamp = datetime.fromisoformat(self._scope["cutoff"].replace("Z", "+00:00"))
        if stamp.tzinfo is None or stamp.utcoffset() is None:
            _fail("native-owner-cutoff")

    def _current_runtime(self):
        base = self._base_operation.runtime_identity()
        _keys(base, {"provider", "codeDigest", "operationId", "isolation"}, "native-base-runtime")
        if (base["provider"] != "wls.process-worker.v1" or base["operationId"] != OPERATION
                or base["isolation"] != "cpu/subprocess/resource-limits"
                or not _HASH.fullmatch(base["codeDigest"])):
            _fail("native-base-runtime")
        return {
            "provider": self.PROVIDER,
            "codeDigest": base["codeDigest"], "operationId": OPERATION,
            "isolation": "cpu/subprocess/resource-limits",
            "resourcePolicy": asdict(self._worker_host.limits),
            "ownerScopeDigest": digest(self._scope),
            "nativeCommit": NATIVE_COMMIT,
            "adapterCodeDigest": self._code_identity,
        }

    def _checked_runtime(self):
        self._verify_code()
        if _binary_hash(self._spatial_binary) != self._spatial_code_digest:
            _fail("native-spatial-binary-changed")
        runtime = self._current_runtime()
        if not _same(runtime, self._runtime):
            _fail("native-runtime-policy-changed")
        return runtime

    def _authorization(self):
        if time.time_ns() / 1_000_000 >= self._valid_until:
            _fail("native-authorization-expired")

    def _check_live(self):
        if self._retired or self._closed:
            _fail("native-owner-retired")
        if threading.get_ident() != self._thread:
            _fail("native-owner-thread")
        self._checked_runtime()
        _safe_root(self._root, self._root_identity)
        self._authorization()

    def _open_host(self, *, resume):
        from ciw.agent_api import AgentHost
        return AgentHost(
            registry=self._registry, inputs=deepcopy(self._inputs),
            output_dir=self._root, resume=resume, allow_operations=(OPERATION,),
            candidate_domains={}, comparisons={}, check_suites={},
            max_executions=MAX_ATTEMPTS, max_nodes=1,
        )

    def _snapshot(self):
        """Native byte authority under its lifetime lock; no WLS persistence."""
        from ciw.agent_recovery import RecoveryStore
        self._authorization()
        _safe_root(self._root, self._root_identity)
        store = RecoveryStore(self._root, resume=True)
        try:
            expected_state = self._preflight_snapshot(store)
            state, artifacts = store.load()
            if digest(state) != expected_state:
                _fail("native-checkpoint-changed-after-preflight")
            _safe_root(self._root, self._root_identity)
            self._validate_snapshot(state, artifacts)
            # Response files are not RecoveryStore artifacts. Read their exact
            # bytes while native writer lock is held; bind values to checkpoint.
            responses = {}
            for attempt, item in state["attempts"].items():
                if item["state"] == "finished":
                    directory = self._root / attempt
                    _safe_root(directory)
                    raw = _file_bytes(directory / "response.json", 262_144)
                    if not _same(native_loads(raw.decode("utf-8")), item["response"]):
                        _fail("native-response-file-binding")
                    responses[attempt] = raw
            store.check_current()
            _safe_root(self._root, self._root_identity)
            return state, artifacts, responses
        finally:
            store.close()

    @staticmethod
    def _preflight_snapshot(store):
        """Narrow the pinned native reader's larger budgets before blob IO.

        This is a refusal-only guard under the existing native writer lock.
        RecoveryStore.load still validates the original checkpoint seal and
        artifact bytes. No replacement state is published or passed to it.
        """
        store.check_current()
        raw = _file_bytes(store.root / "checkpoint.json", MAX_ARTIFACT_BYTES)
        sealed = native_loads(raw.decode("utf-8"))
        _keys(sealed, {"state", "sha256"}, "native-checkpoint-preflight-fields")
        state = sealed["state"]
        if type(state) is not dict:
            _fail("native-checkpoint-preflight-state")
        index, attempts = state.get("artifacts"), state.get("attempts")
        if (type(index) is not dict or not 2 <= len(index) <= 2 + 3 * MAX_ATTEMPTS
                or type(attempts) is not dict or len(attempts) > MAX_ATTEMPTS
                or any(type(key) is not str or not re.fullmatch(r"a-[0-9a-f]{64}", key)
                       or type(size) is not int or not 1 <= size <= MAX_ARTIFACT_BYTES
                       for key, size in index.items())
                or sum(index.values()) > MAX_RETAINED_BYTES):
            _fail("native-checkpoint-preflight-budget")
        return digest(state)

    def _validate_snapshot(self, state, artifacts):
        from ciw.agent_api import AUTHORITY
        from ciw.control_checks import inspect_record
        _keys(state, {"schema", "policy", "aliases", "artifacts", "generated",
                      "domains", "attempts"}, "native-state-fields")
        if (state["schema"] != "ciw.agent-recovery.v1"
                or not _same(state["policy"], self._policy)
                or state["aliases"] != self._aliases or state["domains"] != {}
                or type(state["attempts"]) is not dict
                or len(state["attempts"]) > MAX_ATTEMPTS
                or len(artifacts) > 2 + 3 * MAX_ATTEMPTS
                or sum(map(len, artifacts.values())) > MAX_RETAINED_BYTES):
            _fail("native-state-policy")
        for alias, original in self._inputs.items():
            if artifacts.get(self._aliases[alias]) != original:
                _fail("native-original-input-bytes")
        generated = state["generated"]
        if (type(generated) is not list or len(set(generated)) != len(generated)
                or set(generated) != set(artifacts) - set(self._aliases.values())):
            _fail("native-generated-closure")
        parsed = {}
        for key, raw in artifacts.items():
            if len(raw) > MAX_ARTIFACT_BYTES:
                _fail("native-artifact-bound")
            value = native_loads(raw.decode("utf-8"))
            parsed[key] = value
            if key in self._aliases.values():
                continue
            if value.get("schema") == "ciw.experiment.v1":
                if not _same(value, self._graph):
                    _fail("native-experiment-binding")
            elif value.get("schema") == "ciw.graph-run.v1":
                self._check_graph(value)
                inspect_record(value)
            elif "workspace_version" in value:
                self._check_workspace(value)
            else:
                _fail("native-artifact-profile")
        used, session_owners, execution_owners, result_owners = set(), set(), set(), set()
        for attempt, item in state["attempts"].items():
            if type(attempt) is not str or not _ATTEMPT.fullmatch(attempt):
                _fail("native-attempt-id")
            _keys(item, {"request", "response", "state"}, "native-attempt-fields")
            expected_request = {
                "source": _artifact_binding(self._inputs["source"], self._run),
                "experiment": _artifact_binding(self._inputs["inspection"], self._graph),
                "host_policy_sha256": self._policy_digest,
            }
            if not _same(item["request"], expected_request):
                _fail("native-attempt-request")
            response = item["response"]
            if (type(response) is not dict or response.get("attempt") != attempt
                    or response.get("reused_response") is not False
                    or not _same(response.get("authority"), AUTHORITY)
                    or type(response.get("artifacts")) is not dict):
                _fail("native-attempt-response")
            if item["state"] == "claimed":
                _keys(response, {"attempt", "status", "reused_response", "execution_outcome",
                                 "reason", "artifacts", "authority"}, "native-claimed-response")
                if (response["status"] != "incomplete" or response["execution_outcome"] != "unknown"
                        or response["artifacts"] != {} or not _text(response["reason"], 2048)):
                    _fail("native-claimed-outcome")
                continue
            if item["state"] != "finished":
                _fail("native-attempt-state")
            names = list(response["artifacts"])
            if names != ["experiment", "graph-run", "workspace"][:len(names)]:
                _fail("native-attempt-artifact-order")
            for name, binding in response["artifacts"].items():
                if type(binding) is not dict or binding.get("artifact_id") not in generated:
                    _fail("native-attempt-artifact")
                key = binding["artifact_id"]
                if not _same(binding, _artifact_binding(artifacts[key], parsed[key])):
                    _fail("native-attempt-byte-binding")
                schema = {"experiment": "ciw.experiment.v1", "graph-run": "ciw.graph-run.v1",
                          "workspace": None}[name]
                if (schema is not None and parsed[key].get("schema") != schema
                        or name == "workspace" and "workspace_version" not in parsed[key]):
                    _fail("native-attempt-artifact-type")
                used.add(key)
            if response.get("status") in {"completed", "incomplete"}:
                _keys(response, {"attempt", "status", "reused_response", "artifacts", "authority",
                                 "session_id", "execution_ids", "result_ids"}, "native-finished-response")
                if names != ["experiment", "graph-run", "workspace"]:
                    _fail("native-finished-artifacts")
                graph = parsed[response["artifacts"]["graph-run"]["artifact_id"]]
                workspace = parsed[response["artifacts"]["workspace"]["artifact_id"]]
                execution, result = self._graph_occurrence(graph)
                if (response["status"] != graph["status"]
                        or response["session_id"] != graph["session_id"]
                        or response["execution_ids"] != ([] if execution is None else [execution["execution_id"]])
                        or response["result_ids"] != ([] if result is None else [result["result_id"]])
                        or not _same(workspace.get("executions", []), [] if execution is None else [execution])
                        or not _same(workspace["results"], [] if result is None else [result])):
                    _fail("native-finished-cross-binding")
                if graph["session_id"] in session_owners:
                    _fail("native-session-reused-between-attempts")
                session_owners.add(graph["session_id"])
                if execution is not None:
                    if execution["execution_id"] in execution_owners:
                        _fail("native-execution-reused-between-attempts")
                    execution_owners.add(execution["execution_id"])
                if result is not None:
                    if result["result_id"] in result_owners:
                        _fail("native-result-reused-between-attempts")
                    result_owners.add(result["result_id"])
            elif response.get("status") == "failed":
                required = {"attempt", "status", "reused_response", "artifacts", "authority", "reason"}
                if set(response) not in (required, required | {"workspace_retention"}):
                    _fail("native-failed-response")
                if not _text(response["reason"], 4096):
                    _fail("native-failed-reason")
                if ("workspace_retention" in response
                        and response["workspace_retention"] != "failed; inspect operator output directory"):
                    _fail("native-failed-retention")
            else:
                _fail("native-response-status")
        if used != set(generated):
            # Unpublished artifacts can remain in memory after output retention
            # failure. They are not silently admitted under a different attempt.
            _fail("native-unbound-generated-artifacts")

    def _check_workspace(self, value):
        from ciw.session import _timestamp
        required = {"workspace_version", "saved_at", "run", "selection", "results", "view_settings"}
        version = value.get("workspace_version")
        _keys(value, required | ({"executions"} if version == 2 else set()), "native-workspace-profile")
        executions = value.get("executions", [])
        if (type(version) is not int or version not in {1, 2}
                or not _same(value["run"], self._run)
                or value["view_settings"] != {} or type(value["results"]) is not list
                or type(executions) is not list or len(executions) > 1
                or len(value["results"]) > len(executions)
                or (version == 2) != bool(executions)):
            _fail("native-workspace-bound")
        expected_selection = {
            "run_id": self._run["run_id"], "channel": "event", "interval_s": [0, 1],
            "cursor_s": 0, "coordinate_frame": "wls-domain-index", "revision": 0,
        }
        if not _same(value["selection"], expected_selection):
            _fail("native-workspace-selection")
        _timestamp(value["saved_at"], "Native workspace saved_at")
        if not executions:
            return
        execution = executions[0]
        result = value["results"][0] if value["results"] else None
        self._inspect_occurrence(execution, result)

    def _check_graph(self, value):
        # Native inspect_record subsequently verifies graph seals/contracts.
        _keys(value, {"schema", "experiment", "contracts", "session_id", "source_evidence_id",
                      "order", "nodes", "status", "record_digest"}, "native-graph-fields")
        if (value["schema"] != "ciw.graph-run.v1" or not _same(value["experiment"], self._graph)
                or type(value["session_id"]) is not str or not _SESSION.fullmatch(value["session_id"])
                or value["source_evidence_id"] != self._run["evidence_id"]
                or value["order"] != ["inspect"] or set(value["nodes"]) != {"inspect"}
                or not _same(value["contracts"], {OPERATION: self._registry.contract(OPERATION)})):
            _fail("native-graph-binding")
        execution, result = self._graph_occurrence(value)
        expected_status = "completed" if value["nodes"]["inspect"]["status"] == "completed" else "incomplete"
        if value["status"] != expected_status:
            _fail("native-graph-status")
        if execution is not None:
            self._inspect_occurrence(execution, result)

    @staticmethod
    def _graph_occurrence(graph):
        node = graph["nodes"]["inspect"]
        if node.get("status") == "error":
            _keys(node, {"status", "refusal"}, "native-node-error")
            return None, None
        if node.get("status") == "output_rejected":
            _keys(node, {"status", "reason", "retained"}, "native-node-output-rejected")
            node = node["retained"]
        _keys(node, {"status", "execution", "result"}, "native-node-profile")
        if node["status"] not in {"completed", "refused"}:
            # Native error/output_rejected are honest nonterminal inspection
            # cases, but not supported by this first retained occurrence profile.
            _fail("native-node-outcome-profile")
        if (node["status"] == "completed") != (node["result"] is not None):
            _fail("native-node-status")
        return node["execution"], node["result"]

    def _inspect_occurrence(self, execution, result):
        disposition = {
            "worker_cancelled": "cancelled", "worker_time-limited": "time-limited",
            "worker_failed": "failed",
        }.get(execution.get("refusal", {}).get("code"), execution.get("status"))
        occurrence = {
            "schema": "wls.ncp-native-attempt-occurrence.v1",
            "recording": self._run, "execution": execution, "result": result,
            "disposition": disposition,
        }
        inspected = inspect_native_attempt_source_occurrence(
            occurrence, expected_payload=self._payload, expected_refs=self._refs,
            expected_runtime=self._runtime, source_bytes=self._source_bytes,
        )
        if (result is not None
                and result["data"]["nativeOutput"]["workerCodeDigest"] != self._spatial_code_digest):
            _fail("native-nested-spatial-code-binding")
        return inspected

    def execute(self, attempt):
        """Retry an existing native attempt or dispatch exactly one fresh one."""
        self._check_live()
        if type(attempt) is not str or not _ATTEMPT.fullmatch(attempt):
            _fail("native-attempt-id")
        try:
            state, _, _ = self._snapshot()
            reused = attempt in state["attempts"]
            # Unknown recovered claims return their original checkpoint response.
            # Never ask execute to query or resume an existing attempt.
            if not reused:
                if len(state["attempts"]) >= MAX_ATTEMPTS:
                    _fail("native-attempt-capacity")
                self._authorization()
                if self._cancelled is not None and self._cancelled.is_set():
                    _fail("native-cancelled-before-dispatch")
                with self._open_host(resume=True) as host:
                    self._checked_runtime()
                    _safe_root(self._root, self._root_identity)
                    transport = host.call("net_execute", {
                        "source": "source", "graph": "inspection", "attempt": attempt,
                    })
                    if type(transport.get("reused_response")) is not bool:
                        _fail("native-transport-retry-indicator")
                    reused = transport["reused_response"]
            return self._readback(attempt, reused=reused)
        except BaseException:
            # Includes checkpoint/storage failure, interruption and unsupported
            # output shape. Original native files remain for explicit recovery.
            self._retired = True
            raise

    def reopen(self, attempt):
        """No provider invocation or replacement execution/result identity."""
        self._check_live()
        if type(attempt) is not str or not _ATTEMPT.fullmatch(attempt):
            _fail("native-attempt-id")
        try:
            return self._readback(attempt, reused=True)
        except BaseException:
            self._retired = True
            raise

    def _readback(self, attempt, *, reused):
        state, artifacts, responses = self._snapshot()
        if attempt not in state["attempts"]:
            _fail("native-attempt-not-found")
        item = state["attempts"][attempt]
        response = item["response"]
        inputs = {
            alias: {"binding": _artifact_binding(raw, native_loads(raw.decode("utf-8"))),
                    **_bytes_descriptor(raw)}
            for alias, raw in self._inputs.items()
        }
        outputs = {
            name: {"binding": deepcopy(binding), **_bytes_descriptor(artifacts[binding["artifact_id"]])}
            for name, binding in response["artifacts"].items()
        }
        inspection = None
        if item["state"] == "finished" and response["status"] in {"completed", "incomplete"}:
            graph = native_loads(artifacts[response["artifacts"]["graph-run"]["artifact_id"]].decode("utf-8"))
            execution, result = self._graph_occurrence(graph)
            if execution is not None:
                checked = self._inspect_occurrence(execution, result)
                inspection = {
                    "schema": "wls.native-attempt-source-inspection.v1",
                    "operation": OPERATION, "sessionId": graph["session_id"],
                    "executionId": execution["execution_id"],
                    "resultId": None if result is None else result["result_id"],
                    "recordingFile": None if result is None else result["recording_file"],
                    "disposition": checked["disposition"],
                    "retentionEligible": response["status"] == "completed" and result is not None,
                }
        reply = {
            "schema": "wls.native-attempt-readback.v1",
            "attempt": attempt, "nativeState": item["state"],
            "nativeResponse": deepcopy(response), "reusedResponse": reused,
            "hostPolicyDigest": self._policy_digest,
            "ownerScopeDigest": digest(self._scope),
            "runtime": deepcopy(self._runtime),
            "inputs": inputs, "artifacts": outputs,
            "responseFile": None if attempt not in responses else _bytes_descriptor(responses[attempt]),
            "inspection": inspection,
        }
        # The process protocol must write these exact encoded reply bytes and
        # keep this bound. No truncation or JSON parse/stringify byte substitute.
        encode_native_attempt_reply(reply)
        self._checked_runtime()
        _safe_root(self._root, self._root_identity)
        self._authorization()
        return reply

    def close(self):
        # No live native writer survives a method. Close only retires this adapter.
        self._closed = True
        self._source_bytes = b""
        self._inputs = {}

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

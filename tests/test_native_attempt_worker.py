"""Fixed CLI/protocol boundaries, with explicit constructor spies.

Actual native lifecycle and recovery qualification are in test_native_attempts.py.
The spies here do not stand in for a working native recovery store.
"""
import base64
from copy import deepcopy
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from wls import native_attempt_worker as worker
from wls.workers import Limits


def request(source=b'{"type":"FeatureCollection","features":[]}'):
    return {
        "schema": "wls.native-attempt-request.v1",
        "action": "execute",
        "attempt": "fixture_attempt",
        "authorizationValidUntil": 1_900_000_000_000,
        "configuration": {
            # These values are opaque to this transport layer. The real owner
            # separately enforces the full source/scope/payload contract.
            "scope": {"fixture": "scope supplied unchanged"},
            "payload": {"fixture": "payload supplied unchanged", "signed": -0.0},
            "artifactRefs": ["fixture:request", "fixture:source"],
            "sourceBytesBase64": base64.b64encode(source).decode("ascii"),
        },
    }


def arguments(root, mode="initialize"):
    return ["--owner-pid", str(os.getpid()), "--output-root", str(root), "--mode", mode]


@pytest.fixture(autouse=True)
def isolated_protocol_state(monkeypatch):
    worker.CANCELLED.clear()
    # invoke inserts the fixed native module location. Keep each protocol test
    # from accumulating that process-global import path.
    monkeypatch.setattr(worker.sys, "path", list(sys.path))
    yield
    worker.CANCELLED.clear()


def prohibit_construction(monkeypatch):
    calls = []

    def forbidden(name):
        def refuse(*args, **kwargs):
            calls.append(name)
            pytest.fail("Protocol refusal reached " + name)
        return refuse

    for name in ("_profile", "fixed_worker_host", "NativeAttemptOwner"):
        monkeypatch.setattr(worker, name, forbidden(name))
    return calls


@pytest.mark.parametrize("size", [4097, 4098, 4099])
def test_oversized_decoded_source_refuses_before_profile_host_or_store(monkeypatch, tmp_path, size):
    calls = prohibit_construction(monkeypatch)
    value = request(b"x" * size)
    # 4097 bytes have the same base64 text length as 4096 bytes. A text-length
    # check alone is insufficient; the decoded bound must still precede I/O.
    if size == 4097:
        assert len(value["configuration"]["sourceBytesBase64"]) == len(
            base64.b64encode(b"x" * 4096)
        )
    root = tmp_path / "never-created"
    with pytest.raises(ValueError, match="native-owner-source-base64"):
        worker.invoke(value, output_root=root, mode="initialize")
    assert calls == []
    assert not root.exists()


@pytest.mark.parametrize("source", [b"\0", b"\xff", b"\xff\xff", b"abc", b"x" * 4096])
def test_canonical_base64_preserves_original_bytes_at_both_bounds(source):
    text = base64.b64encode(source).decode("ascii")
    assert worker._source_bytes(text) == source


@pytest.mark.parametrize("text", [
    None, b"Zg==", [], "", "Zg", "Zg=", "Zg===",
    " Zg==", "Zg==\n", "Zg==\r\n", "Zg==\0", "_w==", "Zg＝＝",
    # Decoders can accept these nonzero unused pad bits, producing the same
    # bytes as Zg== and //8=. Canonical spelling must refuse them.
    "Zh==", "//9=",
])
def test_noncanonical_base64_refuses_before_any_construction(monkeypatch, tmp_path, text):
    calls = prohibit_construction(monkeypatch)
    value = request()
    value["configuration"]["sourceBytesBase64"] = text
    with pytest.raises(ValueError):
        worker.invoke(value, output_root=tmp_path / "unused", mode="initialize")
    assert calls == []


@pytest.mark.parametrize("level,name", [
    ("request", "outputRoot"), ("request", "mode"), ("request", "executable"),
    ("request", "operation"), ("request", "codePins"), ("request", "resourcePolicy"),
    ("configuration", "outputRoot"), ("configuration", "importPath"),
    ("configuration", "operation"), ("configuration", "codeManifest"),
    ("configuration", "resourcePolicy"), ("configuration", "sourcePath"),
])
def test_stdin_cannot_select_constructor_paths_providers_or_operations(
        monkeypatch, tmp_path, level, name):
    calls = prohibit_construction(monkeypatch)
    value = request()
    target = value if level == "request" else value["configuration"]
    target[name] = "fixture:injected"
    with pytest.raises(ValueError, match="native-owner-protocol-fields"):
        worker.invoke(value, output_root=tmp_path / "unused", mode="initialize")
    assert calls == []


@pytest.mark.parametrize("level,name", [
    ("request", "schema"), ("request", "action"), ("request", "attempt"),
    ("request", "authorizationValidUntil"), ("request", "configuration"),
    ("configuration", "scope"), ("configuration", "payload"),
    ("configuration", "artifactRefs"), ("configuration", "sourceBytesBase64"),
])
def test_missing_protocol_fields_refuse_before_construction(monkeypatch, tmp_path, level, name):
    calls = prohibit_construction(monkeypatch)
    value = request()
    del (value if level == "request" else value["configuration"])[name]
    with pytest.raises(ValueError, match="native-owner-protocol-fields"):
        worker.invoke(value, output_root=tmp_path / "unused", mode="initialize")
    assert calls == []


@pytest.mark.parametrize("field,value,mode", [
    ("schema", "wls.other.v1", "initialize"),
    ("action", "shell", "initialize"),
    ("action", "reopen", "initialize"),
    ("action", "execute", "automatic"),
])
def test_invalid_action_or_initialize_reopen_refuses_before_construction(
        monkeypatch, tmp_path, field, value, mode):
    calls = prohibit_construction(monkeypatch)
    body = request()
    body[field] = value
    with pytest.raises(ValueError, match="native-owner-action"):
        worker.invoke(body, output_root=tmp_path / "unused", mode=mode)
    assert calls == []


def test_cancellation_before_construction_never_loads_profile_or_creates_store(monkeypatch, tmp_path):
    calls = prohibit_construction(monkeypatch)
    worker.CANCELLED.set()
    with pytest.raises(ValueError, match="native-owner-cancelled-before-construction"):
        worker.invoke(request(), output_root=tmp_path / "unused", mode="initialize")
    assert calls == []


@pytest.mark.parametrize("action,mode", [
    ("execute", "initialize"), ("execute", "resume"), ("reopen", "resume"),
])
def test_valid_protocol_forwards_fixed_bootstrap_and_original_bytes_once(
        monkeypatch, tmp_path, action, mode):
    calls = []
    pins, policy, host = (object(),), Limits(), object()
    raw = b'  {"type":"FeatureCollection","features":[]} \n'
    value = request(raw)
    value["action"] = action
    original = deepcopy(value)
    reply = {"fixture": "original owner return", "signed": -0.0}

    def profile():
        calls.append(("profile",))
        return pins, policy

    def fixed_host(selected_policy):
        assert selected_policy is policy
        calls.append(("host",))
        return host

    class Owner:
        def __init__(self, selected_host, **options):
            assert selected_host is host
            assert options == {
                "payload": value["configuration"]["payload"],
                "artifact_refs": value["configuration"]["artifactRefs"],
                "source_bytes": raw,
                "owner_scope": value["configuration"]["scope"],
                "output_root": tmp_path,
                "code_pins": pins,
                "authorization_valid_until": value["authorizationValidUntil"],
                "cancelled": worker.CANCELLED,
                "resume": mode == "resume",
            }
            assert options["payload"] is value["configuration"]["payload"]
            calls.append(("owner",))

        def __enter__(self):
            calls.append(("enter",))
            return self

        def __exit__(self, exc_type, exc, traceback):
            calls.append(("exit", exc_type))

        def execute(self, attempt):
            calls.append(("execute", attempt))
            return reply

        def reopen(self, attempt):
            calls.append(("reopen", attempt))
            return reply

    monkeypatch.setattr(worker, "_profile", profile)
    monkeypatch.setattr(worker, "fixed_worker_host", fixed_host)
    monkeypatch.setattr(worker, "NativeAttemptOwner", Owner)
    assert worker.invoke(value, output_root=tmp_path, mode=mode) is reply
    assert value == original
    assert calls == [
        ("profile",), ("host",), ("owner",), ("enter",),
        (action, "fixture_attempt"), ("exit", None),
    ]


@pytest.mark.parametrize("mode", ["initialize", "resume"])
def test_fixed_constructor_argv_accepts_only_explicit_modes(tmp_path, mode):
    assert worker._arguments(arguments(tmp_path, mode)) == (tmp_path, mode)


@pytest.mark.parametrize("values", [
    [], ["--owner-pid", "123"],
    ["--owner-pid", "123", "--output-root", "/tmp/root", "--mode", "auto"],
    ["--owner-pid", "123", "--mode", "initialize", "--output-root", "/tmp/root"],
    ["--parent", "123", "--output-root", "/tmp/root", "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "relative", "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "/tmp/../root", "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "", "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "/tmp/\0root", "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "/" + "é" * 2048, "--mode", "initialize"],
    ["--owner-pid", "123", "--output-root", "/tmp/root", "--mode", "initialize", "--extra"],
])
def test_fixed_constructor_argv_refuses_unknown_order_path_or_flags(values):
    # The owner PID's canonical spelling and actual parent identity are guarded
    # by bind_pipeline_owner at module entry, before main() or heavier imports.
    with pytest.raises(ValueError, match="native-owner-(constructor-arguments|output-root)"):
        worker._arguments(values)


def streams(monkeypatch, raw, *, writer=None):
    stdin = io.BytesIO(raw)
    stdout = io.BytesIO() if writer is None else writer
    stderr = io.StringIO()
    monkeypatch.setattr(worker.sys, "stdin", SimpleNamespace(buffer=stdin))
    monkeypatch.setattr(worker.sys, "stdout", SimpleNamespace(buffer=stdout))
    monkeypatch.setattr(worker.sys, "stderr", stderr)
    return stdin, stdout, stderr


def test_main_emits_one_exact_reply_and_only_the_readiness_marker(monkeypatch, tmp_path):
    value = request()
    raw = json.dumps(value, separators=(",", ":")).encode()
    _, stdout, stderr = streams(monkeypatch, raw)
    reply = {"schema": "fixture:reply", "signed": -0.0}
    calls = []

    def invoke(body, **options):
        calls.append((body, options))
        return reply

    monkeypatch.setattr(worker, "invoke", invoke)
    worker.main(arguments(tmp_path))
    assert calls == [(value, {"output_root": tmp_path, "mode": "initialize"})]
    assert stdout.getvalue() == b'{"schema":"fixture:reply","signed":-0.0}'
    assert stderr.getvalue() == "WLS_NATIVE_ATTEMPT_READY\n"


@pytest.mark.parametrize("raw", [
    b" " * 131073, b'{"action":"execute","action":"reopen"}',
    b'{"secret":"\xff"}', b"\xef\xbb\xbf{}", b"{} trailing",
])
def test_main_refuses_oversized_or_non_strict_json_before_invoke(monkeypatch, tmp_path, raw):
    _, stdout, stderr = streams(monkeypatch, raw)
    monkeypatch.setattr(worker, "invoke", lambda *a, **k: pytest.fail("Malformed input reached invoke"))
    with pytest.raises((ValueError, UnicodeError)):
        worker.main(arguments(tmp_path))
    assert stdout.getvalue() == b""
    assert stderr.getvalue() == "WLS_NATIVE_ATTEMPT_READY\n"


def test_main_cancelled_before_request_never_invokes_owner(monkeypatch, tmp_path):
    _, stdout, _ = streams(monkeypatch, json.dumps(request()).encode())
    monkeypatch.setattr(worker, "invoke", lambda *a, **k: pytest.fail("Cancelled request reached invoke"))
    worker.CANCELLED.set()
    with pytest.raises(ValueError, match="native-owner-cancelled-before-request"):
        worker.main(arguments(tmp_path))
    assert stdout.getvalue() == b""


def test_broken_output_pipe_does_not_retry_owner_dispatch(monkeypatch, tmp_path):
    calls = []

    class BrokenOutput:
        def write(self, raw):
            raise BrokenPipeError("fixture:consumer-closed")

        def flush(self):
            pytest.fail("Failed output must not be retried")

    streams(monkeypatch, json.dumps(request()).encode(), writer=BrokenOutput())

    def invoke(body, **options):
        calls.append(body["attempt"])
        return {"fixture": "already durably handled by the owner"}

    monkeypatch.setattr(worker, "invoke", invoke)
    with pytest.raises(BrokenPipeError):
        worker.main(arguments(tmp_path))
    assert calls == ["fixture_attempt"]


@pytest.mark.skipif(sys.platform != "linux", reason="Fixed CLI requires Linux parent ownership")
@pytest.mark.parametrize("source_size", [4097, 4099])
def test_actual_cli_protocol_refusal_is_bounded_generic_and_creates_no_native_root(
        tmp_path, source_size):
    # This is actual fixed-entrypoint execution, but no accepted native attempt.
    # Oversized source refusal must precede even the trusted profile read, so no
    # current compiled worker or provisioned manifest is needed for this test.
    root = tmp_path / "must-not-be-created"
    body = request(b"x" * source_size)
    body["attempt"] = "PRIVATE_FIXTURE_SENTINEL"
    result = subprocess.run(
        [sys.executable, "-m", "wls.native_attempt_worker", *arguments(root)],
        input=json.dumps(body, separators=(",", ":")).encode(),
        capture_output=True, cwd=ROOT,
        env={**os.environ, "PYTHONPATH": str(ROOT / "python")},
        timeout=20, check=False,
    )
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == b"WLS_NATIVE_ATTEMPT_READY\nWLS_NATIVE_ATTEMPT_REFUSED\n"
    assert b"PRIVATE_FIXTURE_SENTINEL" not in result.stderr
    assert not root.exists()


@pytest.mark.parametrize('mutation,code', [
    ('path-selector', 'native-owner-protocol-fields'),
    ('path-traversal', 'native-owner-bootstrap-file'),
    ('wider-resources', 'native-owner-bootstrap-profile'),
    ('wrong-commit', 'native-owner-bootstrap-profile'),
    ('uppercase-hash', 'native-owner-bootstrap-file'),
])
def test_fixed_profile_refuses_runtime_paths_policy_or_identity_replacement(
        monkeypatch, tmp_path, mutation, code):
    value = json.loads((ROOT / 'source-registry/native-attempt-owner-profile.json').read_text())
    if mutation == 'path-selector': value['files'][0]['path'] = '/tmp/caller-selected-provider.py'
    elif mutation == 'path-traversal': value['files'][0]['name'] = 'wls/../../provider.py'
    elif mutation == 'wider-resources': value['resourcePolicy']['cpu_seconds'] += 1
    elif mutation == 'wrong-commit': value['nativeCommit'] = '0' * 40
    elif mutation == 'uppercase-hash': value['files'][0]['sha256'] = 'sha256:' + 'A' * 64
    profile = tmp_path / 'source-registry/native-attempt-owner-profile.json'
    profile.parent.mkdir();profile.write_text(json.dumps(value))
    monkeypatch.setattr(worker, 'ROOT', tmp_path)
    with pytest.raises(ValueError, match=code): worker._profile()


def test_fixed_profile_cannot_omit_required_native_readback_code(monkeypatch, tmp_path):
    value = json.loads((ROOT / 'source-registry/native-attempt-owner-profile.json').read_text())
    row = value['files'][0]
    value['files'] = [row]
    relative = 'python/' + row['name'] if row['name'].startswith('wls/') else 'adapters/vendor/' + row['name']
    source = tmp_path / relative
    source.parent.mkdir(parents=True);source.write_bytes((ROOT / relative).read_bytes())
    profile = tmp_path / 'source-registry/native-attempt-owner-profile.json'
    profile.parent.mkdir();profile.write_text(json.dumps(value))
    monkeypatch.setattr(worker, 'ROOT', tmp_path)
    with pytest.raises(ValueError, match='native-owner-bootstrap-source-closure'): worker._profile()


def test_fixed_profile_file_symlink_refuses_before_read(monkeypatch, tmp_path):
    profile = tmp_path / 'source-registry/native-attempt-owner-profile.json'
    profile.parent.mkdir();profile.symlink_to(ROOT / 'source-registry/native-attempt-owner-profile.json')
    monkeypatch.setattr(worker, 'ROOT', tmp_path)
    with pytest.raises(ValueError, match='native-owner-profile-symlink'): worker._profile()

"""Fixed one-shot native attempt owner CLI.

No browser capability or request-selected filesystem/provider configuration.
The owner-provisioned bootstrap manifest pins the closed source/runtime profile."""
import sys

if __name__ == "__main__":
    # Install before heavier imports or waiting on stdin. The parent PID comes
    # only from fixed spawn argv, with the same guarded parser as pipeline_worker.
    from .process_ownership import bind_pipeline_owner
    bind_pipeline_owner(sys.argv[1:3])

import base64
import hashlib
import math
from pathlib import Path
import re
import signal
from threading import Event

CANCELLED = Event()
if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: CANCELLED.set())

from .codec import digest, native_loads
from .runtime import ROOT, host as fixed_worker_host
from .workers import Limits
from .native_attempts import (
    CodePin, NativeAttemptOwner, NATIVE_COMMIT, PROFILE, MAX_SOURCE_BYTES,
    _REQUIRED_CODE, _file_bytes, encode_native_attempt_reply,
)

MAX_REQUEST_BYTES = 131_072
MAX_PROFILE_BYTES = 65_536
MAX_PROFILE_SOURCE_BYTES = 4 * 1_048_576
_HASH = re.compile(r"sha256:[0-9a-f]{64}\Z")
_CODE_NAME = re.compile(
    r"(?:wls/[a-z_][a-z0-9_]*\.py|ncp/src/ciw/[a-z_][a-z0-9_/]*\.py)\Z"
)


def _keys(value, expected):
    if type(value) is not dict or set(value) != set(expected):
        raise ValueError("native-owner-protocol-fields")


def _arguments(values):
    if (len(values) != 6 or values[0] != "--owner-pid"
            or values[2] != "--output-root" or values[4] != "--mode"
            or values[5] not in {"initialize", "resume"}
            or not values[3] or "\0" in values[3]
            or len(values[3].encode("utf-8")) > 4096):
        raise ValueError("native-owner-constructor-arguments")
    root = Path(values[3])
    if not root.is_absolute() or ".." in root.parts:
        raise ValueError("native-owner-output-root")
    return root, values[5]


def _profile():
    """Load only the fixed, owner-provisioned manifest; never self-approve hashes."""
    return _load_profile("native-attempt-owner-profile.json", _REQUIRED_CODE)


def _load_profile(filename, required_code):
    # Only fixed owned entrypoints select one of these literal profiles.
    # No stdin field chooses a filename, required closure or instrument profile.
    profiles = {
        "native-attempt-owner-profile.json": PROFILE,
        "native-async-attempt-owner-profile.json": "wls.native-attempt-point-4k-async.v1",
        "native-diagnostic-attempt-owner-profile.json": "wls.native-attempt-point-4k-diagnostics.v1",
    }
    if filename not in profiles or type(required_code) is not frozenset or not _REQUIRED_CODE <= required_code:
        raise ValueError("native-owner-fixed-profile-selector")
    path = ROOT / "source-registry" / filename
    if any(part.is_symlink() for part in (path, *path.parents)):
        raise ValueError("native-owner-profile-symlink")
    value = native_loads(_file_bytes(path, MAX_PROFILE_BYTES).decode("utf-8"))
    _keys(value, {"schema", "profile", "nativeCommit", "resourcePolicy", "files"})
    expected_policy = vars(Limits())
    policy = value["resourcePolicy"]
    _keys(policy, set(expected_policy))
    if (any(type(policy[name]) is not int
            for name in ("input_bytes", "output_bytes", "memory_bytes", "cpu_seconds"))
            or type(policy["wall_seconds"]) not in (int, float)
            or not math.isfinite(policy["wall_seconds"])):
        raise ValueError("native-owner-bootstrap-resource-types")
    if (value["schema"] != "wls.native-attempt-owner-profile.v1"
            or value["profile"] != profiles[filename] or value["nativeCommit"] != NATIVE_COMMIT
            or digest(value["resourcePolicy"]) != digest(expected_policy)
            or type(value["files"]) is not list
            or not 1 <= len(value["files"]) <= 128):
        raise ValueError("native-owner-bootstrap-profile")
    pins, seen, total = [], set(), 0
    for row in value["files"]:
        _keys(row, {"name", "sha256"})
        name, expected = row["name"], row["sha256"]
        if (type(name) is not str or not _CODE_NAME.fullmatch(name)
                or name in seen or type(expected) is not str or not _HASH.fullmatch(expected)):
            raise ValueError("native-owner-bootstrap-file")
        seen.add(name)
        # Logical names map to two fixed repository roots, never request paths.
        relative = ("python/" + name if name.startswith("wls/")
                    else "adapters/vendor/" + name)
        source = ROOT / relative
        if any(part.is_symlink() for part in (source, *source.parents)):
            raise ValueError("native-owner-bootstrap-source-symlink")
        raw = _file_bytes(source, MAX_PROFILE_SOURCE_BYTES - total)
        total += len(raw)
        if "sha256:" + hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError("native-owner-bootstrap-source-pin")
        pins.append(CodePin(name, source, expected))
    if not required_code <= seen:
        raise ValueError("native-owner-bootstrap-source-closure")
    return tuple(pins), Limits(**value["resourcePolicy"])


def _source_bytes(text):
    # Canonical RFC 4648 spelling; no whitespace, omitted padding or alternate
    # low pad bits. Bound text before decoding.
    if (type(text) is not str or not 0 < len(text) <= ((MAX_SOURCE_BYTES + 2) // 3) * 4
            or not text.isascii()):
        raise ValueError("native-owner-source-base64-bound")
    raw = base64.b64decode(text, validate=True)
    if (not 1 <= len(raw) <= MAX_SOURCE_BYTES
            or base64.b64encode(raw).decode("ascii") != text):
        raise ValueError("native-owner-source-base64")
    return raw


def invoke(request, *, output_root, mode):
    _keys(request, {"schema", "action", "attempt", "authorizationValidUntil", "configuration"})
    if (request["schema"] != "wls.native-attempt-request.v1"
            or request["action"] not in {"execute", "reopen"}
            or mode not in {"initialize", "resume"}
            or mode == "initialize" and request["action"] != "execute"):
        raise ValueError("native-owner-action")
    configuration = request["configuration"]
    _keys(configuration, {"scope", "payload", "artifactRefs", "sourceBytesBase64"})
    # 4097 bytes refuse before manifest I/O, WorkerHost or either native store.
    original = _source_bytes(configuration["sourceBytesBase64"])
    if CANCELLED.is_set():
        raise ValueError("native-owner-cancelled-before-construction")
    pins, policy = _profile()
    # The caller cannot select another native package location.
    sys.path.insert(0, str(ROOT / "adapters/vendor/ncp/src"))
    worker_host = fixed_worker_host(policy)
    with NativeAttemptOwner(
        worker_host,
        payload=configuration["payload"],
        artifact_refs=configuration["artifactRefs"],
        source_bytes=original,
        owner_scope=configuration["scope"],
        output_root=output_root,
        code_pins=pins,
        authorization_valid_until=request["authorizationValidUntil"],
        cancelled=CANCELLED,
        resume=mode == "resume",
    ) as owner:
        return (owner.execute(request["attempt"]) if request["action"] == "execute"
                else owner.reopen(request["attempt"]))


def main(arguments):
    root, mode = _arguments(arguments)
    # Parent ownership and cooperative handler are installed before this marker.
    # It says no more than that; input/profile/native readiness can still refuse.
    sys.stderr.write("WLS_NATIVE_ATTEMPT_READY\n")
    sys.stderr.flush()
    raw = sys.stdin.buffer.read(MAX_REQUEST_BYTES + 1)
    if len(raw) > MAX_REQUEST_BYTES:
        raise ValueError("native-owner-input-bound")
    if CANCELLED.is_set():
        raise ValueError("native-owner-cancelled-before-request")
    request = native_loads(raw.decode("utf-8"))
    reply = invoke(request, output_root=root, mode=mode)
    encoded = encode_native_attempt_reply(reply)
    # One exact complete JSON reply; no new execution on a broken output pipe.
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except Exception:
        # Avoid leaking source payloads or provider exception text through a
        # diagnostic channel after authorization expiry. Original native failure
        # records remain available through the separately authorized read path.
        sys.stderr.write("WLS_NATIVE_ATTEMPT_REFUSED\n")
        sys.stderr.flush()
        raise SystemExit(1) from None

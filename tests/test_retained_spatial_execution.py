"""Retained source inspection validates native bindings without executing again."""
from copy import deepcopy
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
import threading

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from wls.codec import digest, native_loads
from wls.ncp import domain_recording, execute
from wls.retained_spatial import SOURCE_OPERATIONS, inspect_spatial_source_occurrence
from wls.runtime import bind_ncp

RASTER = "wls.geo.read-raster-window.v1"
POINTS = "wls.geo.read-features.v1"
REQUEST_REF = "fixture:spatial-source-request"
SOURCE_REF = "fixture:spatial-source"


def point_payload():
    return {
        "source": {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": "east",
                    "geometry": {"type": "Point", "coordinates": [179, -0.0]},
                    "properties": {
                        "label": "été_日本",
                        "precision": [
                            -0.0, 1e-7, 0.9999999999999999, 1.0000000000000002
                        ],
                        "hidden": "not selected",
                    },
                },
                {
                    "type": "Feature",
                    "id": "west",
                    "geometry": {"type": "Point", "coordinates": [-179, 0]},
                    "properties": {"hidden": "not selected"},
                },
                {
                    "type": "Feature",
                    "id": "outside",
                    "geometry": {"type": "Point", "coordinates": [0, 0]},
                    "properties": {"label": "outside the requested bbox"},
                },
            ],
        },
        "bbox": [170, -10, -170, 10],
        "fields": ["label", "precision"],
    }


def source_payload(operation):
    source = (
        {
            "bytesHex": (ROOT / "fixtures/geospatial/tiled-cog.tif").read_bytes().hex(),
            "level": 0,
            "window": [0, 0, 2, 2],
        }
        if operation == RASTER
        else point_payload()
    )
    return {
        "crs": "EPSG:4326",
        "verticalDatum": None,
        "inputRef": SOURCE_REF,
        "payload": source,
    }


def occurrence(operation, *, invalid=False, cancelled=False):
    event = threading.Event()
    if cancelled:
        event.set()
    registry = bind_ncp(cancelled=event)
    payload = source_payload(operation)
    if invalid:
        if operation == RASTER:
            payload["payload"]["window"] = [0, 0, 0, 1]
        else:
            payload["payload"]["source"]["features"][0]["geometry"]["coordinates"] = [
                "invalid-longitude", 0
            ]
    run = domain_recording(payload, [REQUEST_REF, SOURCE_REF], mode="recorded")
    execution, result = execute(
        registry,
        run,
        {"revision": 0, "channel": "event", "interval_s": [0, 1]},
        operation,
        payload,
    )
    disposition = {
        "worker_cancelled": "cancelled",
        "worker_time-limited": "time-limited",
        "worker_failed": "failed",
    }.get(execution.get("refusal", {}).get("code"), execution["status"])
    return {
        "schema": "wls.ncp-retained-occurrence.v1",
        "recording": run,
        "execution": execution,
        "result": result,
        "disposition": disposition,
    }


@pytest.fixture(scope="module")
def completed_occurrences():
    values = {operation: occurrence(operation) for operation in SOURCE_OPERATIONS}
    for value in values.values():
        assert value["disposition"] == "completed", value["execution"]
    return values


@pytest.fixture(params=SOURCE_OPERATIONS)
def source_occurrence(completed_occurrences, request):
    return deepcopy(completed_occurrences[request.param])


def wire(value):
    return json.dumps(
        value, ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode("utf-8")


def sha(raw):
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def binding(value):
    return value["result"]["data"]["nativeOutput"]


def reseal_outer(value):
    """Keep outer byte, payload and NCP seals coherent for a nested attack."""
    from ciw.operations.runner import seal

    data = value["result"]["data"]
    data["worker"]["output"] = deepcopy(data["nativeOutput"])
    raw = wire(data["nativeOutput"])
    data["worker"]["nativeOutputBytesHex"] = raw.hex()
    data["worker"]["nativeOutputDigest"] = sha(raw)
    seal(value["execution"])
    seal(value["result"])
    return value


def reseal_native(value):
    inner = binding(value)
    raw = wire(inner["nativeResult"])
    inner["nativeOutputBytesHex"] = raw.hex()
    inner["nativeOutputDigest"] = sha(raw)
    return reseal_outer(value)


def no_execution(monkeypatch):
    from wls import spatial, workers

    def forbidden(*_arguments, **_options):
        pytest.fail("Retained inspection attempted worker execution")

    monkeypatch.setattr(workers.WorkerHost, "execute", forbidden)
    monkeypatch.setattr(spatial, "invoke", forbidden)
    monkeypatch.setattr(subprocess, "Popen", forbidden)


def test_actual_source_occurrence_reopens_without_execution(source_occurrence, monkeypatch):
    no_execution(monkeypatch)
    before = deepcopy(source_occurrence)
    inspected = inspect_spatial_source_occurrence(source_occurrence)
    assert inspected == before and source_occurrence == before
    assert inspected is not source_occurrence
    execution = inspected["execution"]
    payload = execution["parameters"]["payload"]
    native = binding(inspected)["nativeResult"]
    assert native["schema"] == "wls.geospatial-source-result.v1"
    assert native["inputDigestCodec"] == "wls-canonical-v1"
    assert native["inputDigest"] == digest(
        {"operation": execution["operation_id"], **payload}
    )
    assert native["inputRef"] == binding(inspected)["retainedInputRef"] == SOURCE_REF
    raw = bytes.fromhex(binding(inspected)["nativeOutputBytesHex"])
    assert sha(raw) == binding(inspected)["nativeOutputDigest"]
    assert digest(native_loads(raw.decode("utf-8"))) == digest(native)


@pytest.mark.parametrize("operation", SOURCE_OPERATIONS)
@pytest.mark.parametrize("outcome", ["failed", "cancelled"])
def test_actual_noncompletion_keeps_native_refusal_without_execution(
    operation, outcome, monkeypatch
):
    value = occurrence(
        operation, invalid=outcome == "failed", cancelled=outcome == "cancelled"
    )
    assert value["result"] is None, value
    assert value["disposition"] == outcome, value
    no_execution(monkeypatch)
    inspected = inspect_spatial_source_occurrence(value)
    assert inspected == value and inspected is not value
    assert inspected["execution"]["status"] == "refused"
    assert inspected["execution"]["refusal"]["code"] == "worker_" + outcome


@pytest.mark.parametrize(
    "field,value",
    [
        ("schema", "wls.geospatial-result.v1"),
        ("inputDigestCodec", "serde-json"),
        ("inputDigestCodec", None),
        ("inputDigest", "sha256:" + "0" * 64),
        ("inputRef", "fixture:other-source"),
        ("operation", "wls.geo.distance.v1"),
        ("horizontalCrs", "EPSG:3857"),
        ("axisOrder", "latitude,longitude"),
        ("verticalDatum", "NAVD88"),
        ("limitations", []),
    ],
)
def test_resealed_native_request_substitutions_are_rejected(
    source_occurrence, field, value
):
    binding(source_occurrence)["nativeResult"][field] = value
    reseal_native(source_occurrence)
    with pytest.raises(ValueError, match="spatial-source-native-request-binding"):
        inspect_spatial_source_occurrence(source_occurrence)


@pytest.mark.parametrize(
    "field,value",
    [
        ("schema", "wls.spatial-worker-binding.v2"),
        ("retainedInputRef", "fixture:other-source"),
        ("workerCodeDigest", "not-a-digest"),
        ("scope", "independently verified physical source"),
    ],
)
def test_nested_binding_is_checked_after_outer_resealing(source_occurrence, field, value):
    binding(source_occurrence)[field] = value
    reseal_outer(source_occurrence)
    with pytest.raises(ValueError, match="spatial-source-worker-binding"):
        inspect_spatial_source_occurrence(source_occurrence)


def test_nested_output_digest_is_checked_after_outer_resealing(source_occurrence):
    binding(source_occurrence)["nativeOutputDigest"] = "sha256:" + "0" * 64
    reseal_outer(source_occurrence)
    with pytest.raises(ValueError, match="spatial-source-native-digest"):
        inspect_spatial_source_occurrence(source_occurrence)


def test_nested_output_bytes_are_bound_to_native_result(source_occurrence):
    altered = deepcopy(binding(source_occurrence)["nativeResult"])
    altered["inputRef"] = "fixture:other-source-in-raw-bytes"
    raw = wire(altered)
    binding(source_occurrence)["nativeOutputBytesHex"] = raw.hex()
    binding(source_occurrence)["nativeOutputDigest"] = sha(raw)
    reseal_outer(source_occurrence)
    with pytest.raises(ValueError, match="spatial-source-native-output-binding"):
        inspect_spatial_source_occurrence(source_occurrence)


def test_nested_signed_zero_change_is_not_hidden_by_python_equality(completed_occurrences):
    value = deepcopy(completed_occurrences[POINTS])
    native = binding(value)["nativeResult"]
    native["result"]["features"][0]["geometry"]["coordinates"][1] = 0.0
    # Keep the original Rust bytes containing -0.0, but consistently re-seal the
    # outer worker and NCP records around the altered decoded nativeResult.
    reseal_outer(value)
    with pytest.raises(ValueError, match="spatial-source-native-output-binding"):
        inspect_spatial_source_occurrence(value)


@pytest.mark.parametrize("refs", [[SOURCE_REF], [SOURCE_REF, REQUEST_REF]])
def test_recording_refs_bind_request_then_source(completed_occurrences, refs):
    from ciw.operations.runner import seal

    value = deepcopy(completed_occurrences[POINTS])
    run = domain_recording(value["execution"]["parameters"]["payload"], refs, mode="recorded")
    value["recording"] = run
    for record in (value["execution"], value["result"]):
        record["run_id"] = run["run_id"]
        record["evidence_id"] = run["evidence_id"]
    value["result"]["data"]["inputEvidenceId"] = run["evidence_id"]
    seal(value["execution"])
    seal(value["result"])
    with pytest.raises(ValueError, match="spatial-source-input-binding"):
        inspect_spatial_source_occurrence(value)


@pytest.mark.parametrize(
    "change",
    ["wrong-occurrence-schema", "unapproved-operation"],
)
def test_inspector_is_restricted_to_the_new_source_scope(completed_occurrences, change):
    from ciw.operations.runner import seal

    value = deepcopy(completed_occurrences[POINTS])
    if change == "wrong-occurrence-schema":
        value["schema"] = "wls.ncp-domain-occurrence.v1"
        error = "product-occurrence-schema"
    else:
        value["execution"]["operation_id"] = "wls.geo.distance.v1"
        seal(value["execution"])
        error = "product-operation-scope"
    with pytest.raises(ValueError, match=error):
        inspect_spatial_source_occurrence(value)


@pytest.mark.parametrize(
    "raw",
    [
        b'{"x":1,"x":2}',
        b'{"x":1e309}',
        b'{"x":1e-9999}',
        b'{"x":9007199254740992}',
        b'{"x":"\xff"}',
        b'{"x":true} trailing',
    ],
)
def test_nested_bytes_use_strict_json_before_projection(completed_occurrences, raw):
    value = deepcopy(completed_occurrences[POINTS])
    binding(value)["nativeOutputBytesHex"] = raw.hex()
    binding(value)["nativeOutputDigest"] = sha(raw)
    reseal_outer(value)
    with pytest.raises((ValueError, UnicodeError)):
        inspect_spatial_source_occurrence(value)


@pytest.mark.parametrize("encoded", ["", "0", "GG", "00" * 49153])
def test_nested_bytes_reject_malformed_or_oversized_hex(completed_occurrences, encoded):
    value = deepcopy(completed_occurrences[POINTS])
    binding(value)["nativeOutputBytesHex"] = encoded
    reseal_outer(value)
    with pytest.raises(ValueError, match="spatial-source-native-bytes"):
        inspect_spatial_source_occurrence(value)


def test_native_field_order_does_not_change_retained_bytes(source_occurrence):
    native = binding(source_occurrence)["nativeResult"]
    raw = json.dumps(
        dict(reversed(list(native.items()))),
        ensure_ascii=False,
        allow_nan=False,
        indent=2,
    ).encode("utf-8")
    binding(source_occurrence)["nativeOutputBytesHex"] = raw.hex()
    binding(source_occurrence)["nativeOutputDigest"] = sha(raw)
    reseal_outer(source_occurrence)
    inspected = inspect_spatial_source_occurrence(source_occurrence)
    assert binding(inspected)["nativeOutputBytesHex"] == raw.hex()


@pytest.mark.parametrize(
    "field,value",
    [
        ("sourceDigest", "sha256:" + "0" * 64),
        ("window", [99, 99, 1, 1]),
        ("overviewLevel", 999),
        ("format", "full-resolution-decoded-image"),
    ],
)
def test_raster_source_bytes_window_and_overview_are_bound(
    completed_occurrences, field, value
):
    changed = deepcopy(completed_occurrences[RASTER])
    binding(changed)["nativeResult"]["result"][field] = value
    reseal_native(changed)
    with pytest.raises(ValueError, match="spatial-source-raster-result-binding"):
        inspect_spatial_source_occurrence(changed)


@pytest.mark.parametrize(
    "field,value",
    [
        ("sourceFeatureCount", True),
        ("returnedFeatureCount", True),
        ("sourceFeatureCount", 4),
        ("returnedFeatureCount", 3),
        ("boundedBeforeParseBytes", 0),
        ("features", {}),
    ],
)
def test_point_counts_and_output_shape_are_bound(completed_occurrences, field, value):
    changed = deepcopy(completed_occurrences[POINTS])
    binding(changed)["nativeResult"]["result"][field] = value
    reseal_native(changed)
    with pytest.raises(ValueError, match="spatial-source-point-result-binding"):
        inspect_spatial_source_occurrence(changed)


@pytest.mark.parametrize("operation", ["wls.geo.inspect-source.v1", POINTS])
def test_actual_point_wire_keeps_signed_zero_unicode_and_binary64_values(
    completed_occurrences, operation
):
    value = completed_occurrences[operation]
    payload = value["execution"]["parameters"]["payload"]
    native = binding(value)["nativeResult"]
    result = native["result"]
    assert native["inputDigest"] == digest({"operation": operation, **payload})
    assert result["sourceFeatureCount"] == 3
    assert result["returnedFeatureCount"] == 2
    assert [row["id"] for row in result["features"]] == ["east", "west"]
    first, second = result["features"]
    assert first["properties"]["label"] == "été_日本"
    assert "hidden" not in first["properties"]
    assert second["properties"] == {}
    expected = payload["payload"]["source"]["features"][0]
    assert digest(first["geometry"]) == digest(expected["geometry"])
    assert digest(first["properties"]["precision"]) == digest(
        expected["properties"]["precision"]
    )
    assert math.copysign(1.0, first["geometry"]["coordinates"][1]) == -1
    assert math.copysign(1.0, first["properties"]["precision"][0]) == -1
    # The actual original Rust bytes, not a Python recreation, must preserve it.
    raw_native = native_loads(
        bytes.fromhex(binding(value)["nativeOutputBytesHex"]).decode("utf-8")
    )
    assert digest(raw_native) == digest(native)


def test_actual_raster_wire_accepts_integral_exponents_and_decimal_values():
    request = {"operation": RASTER, **source_payload(RASTER)}
    # A direct trusted worker call exercises the lexical input before Python can
    # replace the exponent spelling. Its parsed meaning is compared by the shared
    # digest; this is producer qualification, separate from retained inspection.
    request["payload"]["level"] = "__LEVEL__"
    request["payload"]["window"] = "__WINDOW__"
    raw = wire(request).replace(b'"__LEVEL__"', b"0e0").replace(
        b'"__WINDOW__"', b"[0e0,0.0,2e0,2.0]"
    )
    completed = subprocess.run(
        [str(ROOT / "target/debug/wls-geospatial-worker")],
        input=raw,
        capture_output=True,
        timeout=10,
        check=False,
    )
    assert completed.returncode == 0, completed.stderr
    result = native_loads(completed.stdout.decode("utf-8"))
    assert result["inputDigest"] == digest(native_loads(raw.decode("utf-8")))
    assert result["result"]["overviewLevel"] == 0
    assert result["result"]["window"] == [0, 0, 2, 2]
    assert result["result"]["bands"][0] == [0, 1, 1, 2]


@pytest.mark.parametrize("bad_level", [-0.0, True, -1, 0.5, 9007199254740992])
def test_actual_raster_wire_refuses_invalid_unsigned_level(bad_level):
    request = {"operation": RASTER, **source_payload(RASTER)}
    request["payload"]["level"] = bad_level
    completed = subprocess.run(
        [str(ROOT / "target/debug/wls-geospatial-worker")],
        input=wire(request),
        capture_output=True,
        timeout=10,
        check=False,
    )
    assert completed.returncode == 2
    assert completed.stdout == b""

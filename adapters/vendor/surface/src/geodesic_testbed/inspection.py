# SPDX-License-Identifier: MPL-2.0
"""Bounded, replayable inspection-path comparisons over existing transfer records.

This harness consumes records, not meshes, devices or BIM engines. Its caller
owns the spatial mapping and limits. Sampled linear bounds are not continuous
path guarantees, metrology evidence, collision checks or construction approval.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
import uuid
from pathlib import Path
from typing import Any

import numpy as np

from .engine.contract import BOUNDARY_CONTRACT, RUNTIME_VERSION, Units
from .engine.record import RECORD_SCHEMA, TransferRecord
from .engine.routing import RouteConstraints, assess_route

REQUEST_SCHEMA = "surface-inspection-request-v1"
REPORT_SCHEMA = "surface-inspection-study-v1"
SCOPE = "sampled-first-order-planning-only"
MAX_BYTES = 4 * 1024 * 1024
MAX_CANDIDATES = 16
MAX_SAMPLES = 4096
ARRAYS = ("arclength", "gaussian_curvature", "a", "a_rate", "b", "b_rate")
CONTEXT_KEYS = {
    "world_digest",
    "ifc_class",
    "global_id",
    "quantity",
    "spatial_frame_id",
    "mapping_digest",
}
LIMIT_KEYS = {"cross_track_m", "heading_rad", "path_length_m", "wronskian_drift"}


def canonical(value: Any) -> bytes:
    """Full precision, sorted-key UTF-8; no record or legacy digest is redefined."""
    try:
        raw = json.dumps(
            value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
        ).encode("utf-8")
    except (TypeError, ValueError, RecursionError, UnicodeError) as exc:
        raise ValueError("Require finite UTF-8 JSON data") from exc
    if len(raw) > MAX_BYTES:
        raise ValueError("Inspection document exceeds byte limit")
    return raw


def digest(value: Any) -> str:
    return hashlib.sha256(canonical(value)).hexdigest()


def _pairs(items: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in items:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def decode(raw: bytes) -> dict[str, Any]:
    if not isinstance(raw, bytes) or len(raw) > MAX_BYTES:
        raise ValueError("Require bounded UTF-8 bytes")
    try:
        value = json.loads(raw.decode("utf-8"), object_pairs_hook=_pairs)
        canonical(value)  # also rejects exponent overflow and nonfinite literals
    except (UnicodeError, RecursionError, ValueError) as exc:
        raise ValueError("Invalid inspection JSON") from exc
    if type(value) is not dict:
        raise ValueError("Require a JSON object")
    return value


def _keys(value: Any, expected: set[str], name: str) -> None:
    if type(value) is not dict or set(value) != expected:
        raise ValueError(f"{name}: exact fields required")


def _text(value: Any, name: str) -> None:
    if (
        type(value) is not str
        or not 1 <= len(value) <= 256
        or any(ord(char) < 32 for char in value)
    ):
        raise ValueError(f"{name}: require a bounded nonempty identifier")


def _sha(value: Any) -> None:
    if type(value) is not str or re.fullmatch(r"[0-9a-f]{64}", value) is None:
        raise ValueError("Require a complete lowercase SHA-256 digest")


def _finite_number(value: Any) -> bool:
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def _positive(value: Any) -> None:
    if not _finite_number(value) or value <= 0:
        raise ValueError("Limits and tolerance scales must be finite positive numbers")


def validate_request(request: dict[str, Any]) -> None:
    _keys(
        request,
        {
            "schema",
            "scope",
            "context",
            "units",
            "tolerance",
            "limits",
            "candidates",
            "request_digest",
        },
        "request",
    )
    if request["schema"] != REQUEST_SCHEMA or request["scope"] != SCOPE:
        raise ValueError("Unsupported inspection request or scope")
    _keys(request["context"], CONTEXT_KEYS, "context")
    for key, value in request["context"].items():
        _sha(value) if key.endswith("digest") else _text(value, key)
    if request["units"] != {"length": "m", "angle": "radian"}:
        raise ValueError("This profile requires explicit metres and radians; no conversion")
    _keys(request["tolerance"], {"lateral_m", "heading_rad"}, "tolerance")
    _keys(request["limits"], LIMIT_KEYS, "limits")
    for value in (*request["tolerance"].values(), *request["limits"].values()):
        _positive(value)
    candidates = request["candidates"]
    if type(candidates) is not dict or not 1 <= len(candidates) <= MAX_CANDIDATES:
        raise ValueError("Require 1..16 explicit candidate commitments")
    for label, commitment in candidates.items():
        _text(label, "candidate")
        _sha(commitment)
    _sha(request["request_digest"])
    if request["request_digest"] != digest(
        {k: v for k, v in request.items() if k != "request_digest"}
    ):
        raise ValueError("Request digest mismatch")


def _record(document: dict[str, Any]) -> TransferRecord:
    """A deliberately narrow new profile over the unchanged v2 record reader."""
    if type(document) is not dict:
        raise ValueError("Require serialized candidate record objects")
    if document.get("schema") != RECORD_SCHEMA or document.get("contract") != BOUNDARY_CONTRACT:
        raise ValueError("Require the complete v2 transfer contract")
    for key in ARRAYS:
        values = document.get(key)
        if type(values) is not list or not 2 <= len(values) <= MAX_SAMPLES:
            raise ValueError(f"{key}: require 2..4096 samples")
        for value in values:
            if not _finite_number(value):
                raise ValueError(f"{key}: require finite numeric samples, not coercions")
    try:
        record = TransferRecord.from_dict(document)
    except (TypeError, KeyError, AttributeError, OverflowError) as exc:
        raise ValueError("Malformed transfer record") from exc
    # Require complete producer serialization. Prevent ignored summary fields,
    # unknown authority flags, or defaults from surviving as apparently valid.
    if canonical(record.to_dict()) != canonical(document):
        raise ValueError("Record metadata or redundant fields do not round-trip")
    if record.units != Units("m", "radian") or record.arclength[0] != 0.0:
        raise ValueError("Require metre/radian records starting at zero")
    if record.path_type != "geodesic":
        raise ValueError("This Jacobi profile requires a declared geodesic")
    if not record.source_digest or record.resolution.samples != len(record.arclength):
        raise ValueError("Require source identity and consistent resolution sample count")
    if (
        record.resolution.method in ("", "unspecified")
        or not math.isfinite(record.resolution.max_step)
        or record.resolution.max_step <= 0
    ):
        raise ValueError("Require declared finite resolution")
    if (record.a[0], record.a_rate[0], record.b[0], record.b_rate[0]) != (1, 0, 0, 1):
        raise ValueError("The initial transfer map must be the identity")
    # The record describes the published grid, not an inferred denser grid.
    grid = record.grid
    if (
        not math.isclose(record.resolution.max_step, grid["max_step"], rel_tol=1e-12, abs_tol=0.0)
        or record.resolution.uniform != grid["uniform"]
    ):
        raise ValueError("Resolution metadata contradicts the published grid")
    return record


def evaluate(request: dict[str, Any], records: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Compare all committed candidates; retain failures instead of dropping them."""
    captured = decode(canonical({"request": request, "records": records}))
    request, records = captured["request"], captured["records"]
    validate_request(request)
    if type(records) is not dict or set(records) != set(request["candidates"]):
        raise ValueError("Candidate set must exactly match the request")
    lateral = request["tolerance"]["lateral_m"]
    heading = request["tolerance"]["heading_rad"]
    limits = request["limits"]
    constraints = RouteConstraints(
        max_cross_track_error=limits["cross_track_m"],
        max_heading_error=limits["heading_rad"],
        max_path_length=limits["path_length_m"],
    )
    results = []
    modes = set()
    for label in sorted(records):
        document = records[label]
        if digest(document) != request["candidates"][label]:
            raise ValueError(f"Candidate commitment mismatch: {label}")
        record = _record(document)
        modes.add((record.frame, record.observation_mode))
        with np.errstate(over="raise", invalid="raise", divide="raise", under="raise"):
            try:
                assessed = assess_route(
                    record,
                    max_lateral=lateral,
                    max_heading=heading,
                    constraints=constraints,
                    label=label,
                )
                values = {
                    "cross_track_m": assessed.max_cross_track_error,
                    "heading_rad": assessed.max_heading_error,
                    "path_length_m": assessed.path_length,
                    "wronskian_drift": float(np.max(record.wronskian_drift)),
                }
                score = assessed.amplification_score
            except (FloatingPointError, np.linalg.LinAlgError) as exc:
                raise ValueError("Unrepresentable inspection calculation") from exc
        if not all(math.isfinite(v) and v >= 0 for v in (*values.values(), score)):
            raise ValueError("Nonfinite or negative inspection output")
        # Dimensionless utilization, not comparison of metres with radians.
        utilization = {key: values[key] / limits[key] for key in sorted(limits)}
        if not all(math.isfinite(v) for v in utilization.values()):
            raise ValueError("Unrepresentable normalized margin")
        reasons = [key for key in sorted(limits) if values[key] > limits[key]]
        if record.chart is not None and not record.chart.complete:
            reasons.append("truncated_chart")
        results.append(
            {
                "candidate_id": label,
                "record_digest": digest(document),
                "native_source_id": record.source_digest,
                "values": values,
                "utilization": utilization,
                "amplification_score": score,
                "within_sampled_limits": not reasons,
                "failed_limits": reasons,
                "validity_admits_tolerance": record.validity.admits(lateral, heading),
                "validity_reference": record.validity.reference,
            }
        )
    if len(modes) != 1:
        raise ValueError("Candidate transfer frames and observation modes must agree")
    order = sorted(
        results,
        key=lambda item: (
            not item["within_sampled_limits"],
            item["amplification_score"],
            item["candidate_id"],
        ),
    )
    payload = {
        "schema": REPORT_SCHEMA,
        "scope": SCOPE,
        "request": request,
        "records": records,
        "results": results,
        "ranking": [item["candidate_id"] for item in order],
        "runtime_version": RUNTIME_VERSION,
        "numpy_version": np.__version__,
        "may_authorize": False,
        "physical_validation": "not_performed",
        "cryptographic_verification": "not_performed",
    }
    return {**payload, "report_digest": digest(payload)}


def verify(report: dict[str, Any], expected_request: dict[str, Any]) -> dict[str, Any]:
    """Fresh numerical replay of retained inputs, not trust in a saved pass label."""
    captured = decode(canonical({"report": report, "request": expected_request}))
    report, expected_request = captured["report"], captured["request"]
    if type(report) is not dict:
        raise ValueError("Require an inspection report object")
    if canonical(report.get("request")) != canonical(expected_request):
        raise ValueError("Report is not bound to the expected request")
    recomputed = evaluate(expected_request, report.get("records"))
    if canonical(recomputed) != canonical(report):
        raise ValueError("Inspection report differs from fresh numerical replay")
    return {
        "verification_id": str(uuid.uuid4()),
        "verification_kind": "native-record-postprocessing-replay",
        "report_digest": report["report_digest"],
        "request_digest": expected_request["request_digest"],
        "numerical_replay": "matched",
        "scope": SCOPE,
        "cryptographic_verification": "not_performed",
        "may_authorize": False,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("request", type=Path)
    parser.add_argument("records", type=Path, help="JSON map of candidate IDs to full records")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    try:

        def read(path: Path) -> dict[str, Any]:
            with path.open("rb") as stream:
                return decode(stream.read(MAX_BYTES + 1))

        report = evaluate(read(args.request), read(args.records))
        raw = canonical(report) + b"\n"
        with args.output.open("xb") as stream:
            stream.write(raw)
    except (ValueError, OSError, TypeError, KeyError) as exc:
        print(str(exc), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

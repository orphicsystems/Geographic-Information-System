# SPDX-License-Identifier: MPL-2.0
"""One-file display consumer: standard library only until Blender is requested.

This file may be copied into Blender's script environment independently of the
scientific provider. It validates display syntax, not geometry or evidence.
"""

from __future__ import annotations

import json
import math
from collections.abc import Mapping
from typing import Any

FORMAT = "csr-polyline-view.v1"
MAX_POINTS = 100_000
MAX_JSON_BYTES = 16 * 1024 * 1024
MAX_FLOAT32 = 3.4028234663852886e38
_HEADERS = {
    "format": FORMAT,
    "role": "visualization-only",
    "coordinates": "csr-ambient-x0-x1-x2",
    "units": "model-unit",
}
_GEOMETRIES = {0.0: "euclidean-plane", 1.0: "unit-sphere", -1.0: "hyperbolic-plane"}
_KEYS = set(_HEADERS) | {"geometry", "curvature", "source_result_id", "arc_lengths", "positions"}


def _number(value: Any, name: str) -> float:
    if type(value) not in (int, float):
        raise ValueError(f"{name} must be a finite JSON number, not a boolean or string")
    try:
        result = float(value)
    except OverflowError as exc:
        raise ValueError(f"{name} is outside the numeric range") from exc
    if not math.isfinite(result):
        raise ValueError(f"{name} must be finite")
    return result


def validate_view(view: Mapping[str, Any]) -> list[list[float]]:
    """Validate bounded JSON-native data and return independent display positions.

    No NumPy, solver, engine, file access, or scene mutation occurs here.
    A caller reference is neither minted nor authenticated by this function.
    """
    if not isinstance(view, Mapping) or set(view) != _KEYS:
        raise ValueError("view has missing or unexpected fields")
    if any(view[key] != value for key, value in _HEADERS.items()):
        raise ValueError("unsupported display format, role, coordinates or units")
    curvature = _number(view["curvature"], "curvature")
    if curvature not in _GEOMETRIES or view["geometry"] != _GEOMETRIES[curvature]:
        raise ValueError("geometry and curvature disagree")
    reference = view["source_result_id"]
    if reference is not None and (
        not isinstance(reference, str) or not reference.strip() or len(reference) > 512
    ):
        raise ValueError("source_result_id must be null or nonblank with at most 512 characters")
    raw = view["positions"]
    if not isinstance(raw, list) or not 2 <= len(raw) <= MAX_POINTS:
        raise ValueError("positions must have shape (N, 3) with 2 <= N <= 100000")
    positions = []
    for row in raw:
        if not isinstance(row, list) or len(row) != 3:
            raise ValueError("each position must be a three-number JSON array")
        point = [_number(value, "position") for value in row]
        if any(abs(value) > MAX_FLOAT32 for value in point):
            raise ValueError("positions exceed float32 display range")
        positions.append(point)
    raw_s = view["arc_lengths"]
    if not isinstance(raw_s, list) or len(raw_s) != len(positions):
        raise ValueError("arc_lengths must correspond to positions")
    previous = -1.0
    for value in raw_s:
        current = _number(value, "arc_length")
        if current < 0 or current <= previous:
            raise ValueError("arc_lengths must be nonnegative and strictly increasing")
        previous = current
    return positions


def dumps_view(view: Mapping[str, Any]) -> str:
    """Serialize only validated JSON-native display data, never scene commands."""
    validate_view(view)
    text = json.dumps(dict(view), allow_nan=False, sort_keys=True, separators=(",", ":"))
    if len(text.encode("utf-8")) > MAX_JSON_BYTES:
        raise ValueError("view exceeds the 16 MiB transport limit")
    return text


def loads_view(text: str) -> dict[str, Any]:
    """Reject duplicate fields, nonfinite values, and excessive input sizes."""
    if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_JSON_BYTES:
        raise ValueError("expected JSON text no larger than 16 MiB")

    def object_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"duplicate JSON field: {key}")
            result[key] = value
        return result

    def invalid_constant(value):
        raise ValueError(f"non-standard JSON constant: {value}")

    try:
        view = json.loads(text, object_pairs_hook=object_pairs, parse_constant=invalid_constant)
    except RecursionError as exc:
        raise ValueError("JSON nesting is too deep") from exc
    validate_view(view)
    return view


def create_blender_polyline(
    view: Mapping[str, Any], *, name: str = "CSR reference path", collection=None,
):
    """Create a new wire object on Blender's main thread, without loading CSR.

    Callers own display transforms and the scene. Failures clean up only the
    object and mesh created by this call. Reading/validating a view is separate
    from this explicit operation, and never loads bpy itself.
    """
    points = validate_view(view)
    if not isinstance(name, str) or not name.strip():
        raise ValueError("name must be a nonempty string")
    try:
        import bpy
    except ImportError as exc:
        raise RuntimeError(
            "create_blender_polyline must run inside Blender with bpy available"
        ) from exc
    target = bpy.context.collection if collection is None else collection
    mesh = bpy.data.meshes.new(name)
    obj = None
    try:
        mesh.from_pydata(points, [(i, i + 1) for i in range(len(points) - 1)], [])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        obj["csr_view_format"] = view["format"]
        obj["csr_role"] = view["role"]
        obj["csr_geometry"] = view["geometry"]
        obj["csr_coordinates"] = view["coordinates"]
        obj["csr_units"] = view["units"]
        if view["source_result_id"] is not None:
            obj["csr_source_result_id"] = view["source_result_id"]
        target.objects.link(obj)
        return obj
    except Exception:
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
        raise

# SPDX-License-Identifier: MPL-2.0
"""Scientific projection facade over the single stdlib display-format authority."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import numpy as np
from numpy.typing import NDArray

import csr_polyline_view as portable
from csr_polyline_view import FORMAT, MAX_JSON_BYTES, MAX_POINTS, dumps_view, loads_view

from .numpy_api import GeodesicSamples

__all__ = [
    "FORMAT", "MAX_JSON_BYTES", "MAX_POINTS", "dumps_view", "loads_view",
    "to_polyline_view", "validate_view",
]


def validate_view(view: Mapping[str, Any]) -> NDArray[np.float64]:
    """Keep the NumPy return contract while delegating JSON validation entirely."""
    return np.array(portable.validate_view(view), dtype=np.float64)


def to_polyline_view(
    samples: GeodesicSamples, *, source_result_id: str | None = None,
) -> dict[str, Any]:
    """Project samples; never invent or authenticate a scientific result reference."""
    if not isinstance(samples, GeodesicSamples):
        raise TypeError("samples must be GeodesicSamples")
    view = {
        "format": FORMAT,
        "role": "visualization-only",
        "coordinates": "csr-ambient-x0-x1-x2",
        "units": "model-unit",
        "geometry": samples.geometry,
        "curvature": samples.curvature,
        "source_result_id": source_result_id,
        "arc_lengths": samples.arc_lengths.tolist(),
        "positions": samples.positions.tolist(),
    }
    validate_view(view)
    return view

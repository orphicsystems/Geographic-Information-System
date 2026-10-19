# SPDX-License-Identifier: MPL-2.0
"""Array-first access to existing constant-curvature reference geodesics."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numpy.typing import ArrayLike, NDArray

from .engine.spaceforms import SpaceForm

Array = NDArray[np.float64]
CONSTRAINT_ATOL = 1e-10
__all__ = ["GeodesicSamples", "sample_geodesic"]


def _real(value: ArrayLike, name: str, ndim: int) -> Array:
    raw = np.asarray(value)
    if raw.dtype.kind not in "iuf":
        raise ValueError(f"{name} must be real numeric data")
    with np.errstate(over="ignore", invalid="ignore"):
        array = np.array(raw, dtype=np.float64, copy=True)
    if array.ndim != ndim or array.size == 0 or not np.all(np.isfinite(array)):
        raise ValueError(f"{name} must be nonempty, finite and {ndim}-D")
    return array


def _snapshot(value: Array) -> Array:
    array = value.copy()
    array.setflags(write=False)
    return array


def _check_bundle(surface: SpaceForm, positions: Array, tangents: Array) -> None:
    with np.errstate(over="ignore", invalid="ignore"):
        residuals = surface.constraint_residuals(positions, tangents)
    if any(not np.all(np.isfinite(v)) or np.any(v > CONSTRAINT_ATOL) for v in residuals.values()):
        raise ValueError("unit-tangent-bundle constraints exceed the 1e-10 absolute tolerance")
    if surface.K == -1.0 and np.any(positions[..., 2] <= 0):
        raise ValueError("hyperbolic points must lie on the upper sheet")


@dataclass(frozen=True)
class GeodesicSamples:
    """Independent float64 snapshots in CSR's existing ambient chart.

    Arc length is not a simulation clock. Tangents are derivatives with respect
    to arc length, not automatically physical velocities. These are reference
    samples, not an arbitrary-mesh shortest-path solution or a run certificate.
    """

    curvature: float
    arc_lengths: Array
    positions: Array
    tangents: Array

    @property
    def geometry(self) -> str:
        return SpaceForm(self.curvature).name


def sample_geodesic(
    curvature: float,
    arc_lengths: ArrayLike,
    *,
    origin: ArrayLike | None = None,
    direction: ArrayLike | None = None,
) -> GeodesicSamples:
    """Sample the existing SpaceForm.exp reference for K = 0, +1, or -1.

    arc_lengths is a nonnegative, strictly increasing 1-D array, with at least
    one sample. Origin and direction are ambient 3-vectors; direction must be
    a unit tangent. No projection, normalization, axis swap or unit conversion
    is performed. A custom origin requires an explicit direction. Both input
    and output bundle constraints are checked, without altering kernel math.
    """
    k = _real(curvature, "curvature", 0)
    surface = SpaceForm(float(k))
    s = _real(arc_lengths, "arc_lengths", 1)
    if np.any(s < 0) or np.any(s[1:] <= s[:-1]):
        raise ValueError("arc_lengths must be nonnegative and strictly increasing")
    if origin is not None and direction is None:
        raise ValueError("a custom origin requires an explicit direction")
    p = surface.base_point() if origin is None else _real(origin, "origin", 1)
    v = surface.base_frame()[0] if direction is None else _real(direction, "direction", 1)
    if p.shape != (3,) or v.shape != (3,):
        raise ValueError("origin and direction must have shape (3,)")
    _check_bundle(surface, p, v)
    with np.errstate(over="ignore", invalid="ignore"):
        positions, tangents = surface.exp(p, v, s)
    if not np.all(np.isfinite(positions)) or not np.all(np.isfinite(tangents)):
        raise ValueError("geodesic samples overflowed the supported numeric range")
    _check_bundle(surface, positions, tangents)
    return GeodesicSamples(
        surface.K, _snapshot(s), _snapshot(positions), _snapshot(tangents),
    )

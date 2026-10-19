# SPDX-License-Identifier: MPL-2.0
"""Export a heading-column evaluation to CIW's existing C++/Julia providers."""

from __future__ import annotations

import hashlib
import json
import math
from numbers import Real

from .engine.record import TransferRecord


def _number(value):
    if isinstance(value, bool) or not isinstance(value, Real):
        raise ValueError("Require a real value, not a coerced value")
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Require a finite value")
    return value


def heading_response_case(
    record: TransferRecord,
    sample: int,
    delta_heading: float,
    *,
    heading_scale: float = 1.0,
    displacement_scale: float = 1.0,
) -> dict:
    """Evaluate signed transverse displacement b(s) delta_heading, not a new path.

    The record must declare a supported length unit and an established heading
    bound. No lateral perturbation, joint envelope, covariance propagation, chord
    conversion, physical validation or state admission is inferred.
    """
    if not isinstance(record, TransferRecord):
        raise ValueError("Require an existing TransferRecord")
    if type(sample) is not int or not 0 <= sample < len(record.arclength):
        raise ValueError("Require an exact in-range sample index")
    if (
        record.units.length not in {"m", "mm", "normalized_length"}
        or record.units.angle != "radian"
    ):
        raise ValueError("Declare m, mm or normalized_length and radian explicitly")
    delta_heading = _number(delta_heading)
    validity = record.validity
    if (
        "heading" not in validity.directions
        or validity.max_heading is None
        or validity.reference not in {"closed-form", "geodesic-flow-central-difference"}
    ):
        raise ValueError("Heading validity has not been established")
    bound = _number(validity.max_heading)
    if bound <= 0 or abs(delta_heading) > bound:
        raise ValueError("Heading perturbation exceeds its declared validity bound")
    heading_scale = _number(heading_scale)
    displacement_scale = _number(displacement_scale)
    if any(not 1e-100 <= v <= 1e100 for v in (heading_scale, displacement_scale)):
        raise ValueError("Normalization scale outside positive bounds")
    # This full snapshot hash is deliberately distinct from the historical,
    # abbreviated geometry digest. Neither existing identifier is rewritten.
    snapshot = json.dumps(
        record.to_dict(), sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")
    model_digest = "sha256:" + hashlib.sha256(
        b"notation.transfer-snapshot.v1\0" + snapshot
    ).hexdigest()
    return {
        "schema": "notation.linear-map.v1",
        "model": {
            "owner": "Curved-Surface-Runtime",
            "kind": "curved-heading-response.v1",
            "digest": model_digest,
        },
        "frame": record.frame,
        "inputs": [{"id": "initial-heading", "unit": "radian", "scale": heading_scale}],
        "outputs": [
            {
                "id": f"signed-transverse-displacement/sample/{sample}",
                "unit": record.units.length,
                "scale": displacement_scale,
            }
        ],
        "baseline": [0.0],
        "jacobian_row_major": [_number(record.b[sample])],
        "delta": [delta_heading],
        "claim_scope": "first-order-mean-response-only",
        "covariance": "not_propagated",
        "may_authorize": False,
    }

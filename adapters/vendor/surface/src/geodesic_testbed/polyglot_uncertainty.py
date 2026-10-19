# SPDX-License-Identifier: MPL-2.0
"""Shared initial-heading uncertainty across several existing path samples."""
from .polyglot import _number, heading_response_case


def heading_uncertainty_inputs(
    record, samples, delta_heading, heading_variance, *,
    heading_scale=1.0, displacement_scale=1.0,
):
    """Export one uncertain heading, not independent uncertainty at every sample."""
    samples = list(samples)
    if not 1 <= len(samples) <= 8 or len(set(samples)) != len(samples):
        raise ValueError("Declare one to eight distinct path samples")
    variance = _number(heading_variance)
    if variance < 0:
        raise ValueError("Heading variance must be nonnegative")
    cases = [
        heading_response_case(
            record, i, delta_heading, heading_scale=heading_scale,
            displacement_scale=displacement_scale,
        )
        for i in samples
    ]
    case = cases[0]
    case["outputs"] = [c["outputs"][0] for c in cases]
    case["baseline"] = [c["baseline"][0] for c in cases]
    case["jacobian_row_major"] = [c["jacobian_row_major"][0] for c in cases]
    return {
        "schema": "notation.domain-uncertainty-inputs.v1",
        "case": case,
        "covariance_matrix": [[variance]],
        "source_evidence_ids": [],
        "source_covariance_ids": [],
        "assumptions": [
            "All samples share the same initial heading perturbation.",
            "The deterministic mean perturbation passes the existing heading validity gate.",
            "Variance alone does not establish distributional support "
            "inside that validity envelope.",
            "No lateral, surface, calibration or measurement-noise covariance is inferred.",
        ],
    }

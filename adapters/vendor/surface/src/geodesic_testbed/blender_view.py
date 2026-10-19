# SPDX-License-Identifier: MPL-2.0
"""Compatibility import for scientific clients; Blender may use the portable file.

Inside Blender, import csr_polyline_view directly instead of this package to
avoid loading the scientific provider and its NumPy requirements.
"""

from csr_polyline_view import create_blender_polyline as create_polyline

__all__ = ["create_polyline"]

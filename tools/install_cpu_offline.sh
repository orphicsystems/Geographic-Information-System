#!/usr/bin/env bash
# Fresh dependency installation. Requires approved, preprovisioned caches.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${WLS_WHEELHOUSE:?Provide the provisioned hashed wheelhouse path}"
test "$(python3 --version)" = 'Python 3.12.14'
test "$(node --version)" = 'v24.19.0'
test "$(rustc --version | cut -d ' ' -f 2)" = '1.90.0'
test ! -e .venv
test ! -e node_modules
python3 -m venv .venv
.venv/bin/python -m pip install --no-index --require-hashes --find-links "$WLS_WHEELHOUSE" -r requirements.hashed.lock
npm ci --offline --ignore-scripts
.venv/bin/python tools/check_runtime_pins.py

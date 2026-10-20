"""Provision trusted native-owner code pins after explicit source review.

This development tool is never called by the runtime. Default publication is
create-only; --replace-existing explicitly provisions a new source profile.
Existing recovery roots retain their old frozen policy and cannot silently resume
under the resulting changed identity.
"""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.native_attempts import NATIVE_COMMIT, PROFILE, _REQUIRED_CODE
from wls.workers import Limits


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replace-existing', action='store_true')
    profiles = parser.add_mutually_exclusive_group()
    profiles.add_argument('--async-profile', action='store_true')
    profiles.add_argument('--diagnostics-profile', action='store_true')
    args = parser.parse_args()
    required, selected_profile = _REQUIRED_CODE, PROFILE
    filename = 'native-attempt-owner-profile.json'
    if args.async_profile:
        from wls.native_async_attempts import ASYNC_REQUIRED_CODE, ASYNC_PROFILE
        required, selected_profile = ASYNC_REQUIRED_CODE, ASYNC_PROFILE
        filename = 'native-async-attempt-owner-profile.json'
    elif args.diagnostics_profile:
        from wls.native_diagnostic_attempts import DIAGNOSTIC_REQUIRED_CODE
        from wls.native_worker_diagnostics import PROFILE as DIAGNOSTIC_PROFILE
        required, selected_profile = DIAGNOSTIC_REQUIRED_CODE, DIAGNOSTIC_PROFILE
        filename = 'native-diagnostic-attempt-owner-profile.json'
    pins = json.loads((ROOT / 'docs/reference-inventory/vendored-runtime.json').read_text())
    pinned = {row['destination']: row['sha256'] for row in pins}
    files = []
    for name in sorted(required):
        if not re.fullmatch(r'(?:wls/[a-z_][a-z0-9_]*\.py|ncp/src/ciw/[a-z_][a-z0-9_/]*\.py)', name):
            raise ValueError('invalid fixed logical code name')
        relative = 'python/' + name if name.startswith('wls/') else 'adapters/vendor/' + name
        path = ROOT / relative
        if any(part.is_symlink() for part in (path, *path.parents)):
            raise ValueError('source symlink refused: ' + relative)
        sha = hashlib.sha256(path.read_bytes()).hexdigest()
        if name.startswith('ncp/') and pinned.get(relative) != sha:
            raise ValueError('upstream source pin mismatch: ' + relative)
        files.append({'name': name, 'sha256': 'sha256:' + sha})
    value = {'schema': 'wls.native-attempt-owner-profile.v1', 'profile': selected_profile,
             'nativeCommit': NATIVE_COMMIT, 'resourcePolicy': vars(Limits()), 'files': files}
    raw = (json.dumps(value, indent=2) + '\n').encode()
    if len(raw) > 65536:
        raise ValueError('profile byte budget')
    destination = ROOT / 'source-registry' / filename
    if destination.is_symlink():
        raise ValueError('profile symlink refused')
    if destination.exists() and not args.replace_existing:
        if destination.read_bytes() == raw:
            print('UNCHANGED: fixed native attempt code profile')
            return
        raise ValueError('profile exists; explicitly review source and use --replace-existing')
    temporary = destination.with_suffix('.json.provisioning')
    try:
        with temporary.open('xb') as stream:
            stream.write(raw)
        if args.replace_existing:
            os.replace(temporary, destination)
        else:
            os.link(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)
    print(f'PROVISIONED: {len(files)} fixed code pins; native {NATIVE_COMMIT}')


if __name__ == '__main__':
    main()

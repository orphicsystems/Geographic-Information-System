"""Freeze current code/input bytes without changing any acceptance disposition."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]
PREFIXES = ('adapters/', 'apps/', 'contracts/', 'fixtures/', 'python/', 'services/',
            'source-registry/', 'tests/', 'tools/', '.github/')
BUILD_INPUTS = {'Cargo.toml', 'Cargo.lock', 'package.json', 'package-lock.json',
                'requirements.lock', 'requirements.hashed.lock', 'rust-toolchain.toml',
                'tsconfig.json', '.node-version', '.python-version',
                'docs/reference-inventory/vendored-runtime.json',
                'docs/followup/reference-inventory/vendored-runtime.json',
                'docs/map-workbench/github-review-pins.json',
                'docs/map-workbench/runtime-selection.json'}


def freeze(root=ROOT):
    paths = subprocess.check_output(
        ['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=root
    ).decode().split('\0')
    entries = []
    for name in sorted(set(paths)):
        if not name or not (name.startswith(PREFIXES) or name in BUILD_INPUTS):
            continue
        path = root / name
        if path.is_symlink() or not path.is_file():
            raise ValueError('source-input-missing-or-symlink:' + name)
        entries.append({'path': name, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    revision = 'sha256:' + hashlib.sha256(
        json.dumps(entries, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    manifest = {'schema': 'wls.implementation-source-manifest.v1',
                'scope': 'code, tests, inputs and build configuration; reports excluded',
                'revision': revision, 'files': entries}
    (root / 'docs/qualification/source-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(revision, len(entries), 'code/input files')
    return manifest


if __name__ == '__main__':
    freeze()

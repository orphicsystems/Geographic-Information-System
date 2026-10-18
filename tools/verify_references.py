"""Read-only verification of received archives against the governing manifest."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(source, manifest):
    received = {digest(p.read_bytes()): p for p in source.glob('*.zip')}
    rows = []
    for ref in manifest['archives']:
        path = received.get(ref['sha256'])
        row = {'id': ref['id'], 'expectedSha256': ref['sha256'], 'license': ref['license'],
               'repository': ref['repo'], 'status': 'missing', 'files': []}
        if path:
            with ZipFile(path) as archive:
                names = archive.namelist()
                row.update(receivedFilename=path.name, status='pass',
                           archiveComment=archive.comment.decode('utf-8'),
                           commitEvidence='archive metadata only, not Git provenance')
                for requested in ref['paths']:
                    name = ref['archive_root'] + '/' + requested
                    matches = [n for n in names if n.startswith(name) and not n.endswith('/')] if requested.endswith('/') else [name] if name in names else []
                    if not matches:
                        row['status'] = 'failed'
                        row['files'].append({'path': requested, 'status': 'missing'})
                    for name in matches:
                        row['files'].append({'path': name, 'sha256': digest(archive.read(name)), 'status': 'located'})
        rows.append(row)
    extras = [{'filename': p.name, 'sha256': h, 'status': 'supplemental, not substitution for a pinned reference'}
              for h, p in received.items() if h not in {r['sha256'] for r in manifest['archives']}]
    return {'schema': 'wls.reference-verification.v1', 'archives': rows, 'supplemental': extras,
            'allSixMatch': all(r['status'] == 'pass' for r in rows)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('--manifest', type=Path, default=Path('docs/reference-inventory/planned-manifest.json'))
    args = parser.parse_args()
    result = verify(args.source, json.loads(args.manifest.read_text()))
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result['allSixMatch'] else 1)

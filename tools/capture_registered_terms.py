"""Capture already-registered public terms endpoints. Receipts are not rights grants."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_transport import capture

SOURCES = ('cbsa-terms', 'gleif-terms', 'statcan-terms', 'ted-terms')
OUT = ROOT / 'fixtures' / 'recorded-source'
SCOPE = 'Public source terms research; does not grant or adjudicate product action permissions.'


def main():
    summary = []
    for source_id in SOURCES:
        manifest, raw = capture(source_id, max_bytes=262144, timeout=15)
        manifest['qualificationScope'] = SCOPE
        receipt = OUT / f'{source_id}.capture.json'
        receipt.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        if raw is not None:
            (OUT / f'{source_id}.raw').write_bytes(raw)
        summary.append({
            'sourceId': source_id,
            'status': manifest.get('status'),
            'httpStatus': manifest.get('httpStatus'),
            'diagnostic': manifest.get('diagnostic'),
            'byteLength': manifest.get('byteLength'),
            'artifactDigest': manifest.get('artifactDigest'),
        })
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

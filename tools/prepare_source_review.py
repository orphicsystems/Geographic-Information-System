"""Create a private, create-only source-rights evidence draft; grants no authority."""
import argparse
import json
import os
from pathlib import Path
import sys
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_review import PROFILES, review_packet

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', choices=sorted(PROFILES))
    p.add_argument('--output', type=Path, required=True)
    args = p.parse_args()
    inputs = {}
    for source in [args.source, *PROFILES[args.source]]:
        stem = ROOT / 'fixtures/recorded-source' / source
        inputs[source] = (json.loads(stem.with_suffix('.capture.json').read_text()), stem.with_suffix('.raw').read_bytes())
    packet = review_packet(args.source, inputs)
    with args.output.open('x', encoding='utf-8') as out:
        os.chmod(args.output, 0o600)
        out.write(json.dumps(packet, ensure_ascii=False, indent=2) + '\n')
        out.flush(); os.fsync(out.fileno())
    print(json.dumps({'source': args.source, 'candidateCount': packet['candidateCount'],
                      'status': packet['status'], 'canonicalAdmission': False}))

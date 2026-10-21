"""Monthly TradeSignal export. Writes a fingerprinted internal feed. Does not transmit it."""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
from wls.tradesignal_adapter import monthly_export


def main(argv=None):
    parser = argparse.ArgumentParser(description='Build an internal TradeSignal monthly feed.')
    parser.add_argument('--records', required=True, type=Path)
    parser.add_argument('--joins', required=True, type=Path)
    parser.add_argument('--period', required=True)
    parser.add_argument('--generated-at', required=True)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args(argv)
    observations = json.loads(args.records.read_text(encoding='utf-8'))
    joins = json.loads(args.joins.read_text(encoding='utf-8'))
    feed = monthly_export(observations, joins, period=args.period, generated_at=args.generated_at)
    encoded = json.dumps(feed, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')
    args.out.write_bytes(encoded)
    print(feed['feedDigest'])
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except ValueError as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(2)

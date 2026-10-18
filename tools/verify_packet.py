"""Offline integrity verification. This command never imports or executes a provider."""
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.evidence import verify_packet
p=argparse.ArgumentParser();p.add_argument('packet',type=Path);args=p.parse_args()
if args.packet.stat().st_size>4*1048576:raise ValueError('packet-byte-limit')
print(json.dumps(verify_packet(json.loads(args.packet.read_text())),indent=2))

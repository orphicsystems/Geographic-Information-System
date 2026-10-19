"""Offline integrity verification. This command never imports or executes a provider."""
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.evidence import verify_packet,verify_recorded_packet
from wls.codec import native_loads
p=argparse.ArgumentParser();p.add_argument('packet',type=Path);args=p.parse_args()
if args.packet.stat().st_size>4*1048576:raise ValueError('packet-byte-limit')
raw=args.packet.read_bytes()
# Existing synthetic v1 packets retain their historical size profile. Recorded
# packets use the strict shared 1 MiB protocol, including duplicate-key refusal.
packet=native_loads(raw) if len(raw)<=1048576 else json.loads(raw)
if packet.get('schema')=='wls.recorded-evidence-packet.v1':
    if len(raw)>1048576:raise ValueError('recorded-packet-byte-limit')
    result=verify_recorded_packet(packet)
else:result=verify_packet(packet)
print(json.dumps(result,indent=2))

"""Local Linux cold backup/restore. Stop Ledger first; keep manifest digest separately."""
import argparse,json,sys,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.ledger_snapshot import backup,restore
parser=argparse.ArgumentParser(description=__doc__)
commands=parser.add_subparsers(dest='command',required=True)
for name in ('backup','restore'):
    command=commands.add_parser(name)
    command.add_argument('source',type=Path);command.add_argument('destination',type=Path)
    if name=='restore':command.add_argument('--manifest-digest',required=True)
args=parser.parse_args()
started=time.monotonic()
value=backup(args.source,args.destination) if args.command=='backup' else restore(args.source,args.destination,args.manifest_digest)
value.update(operation=args.command,elapsedSeconds=time.monotonic()-started)
print(json.dumps(value,sort_keys=True))

"""Score explicit bounded benchmark files; never execute a model or authority write."""
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.codec import native_loads
from wls.retrieval_evaluation import evaluate

def main():
    parser=argparse.ArgumentParser();parser.add_argument('dataset',type=Path);parser.add_argument('results',type=Path);args=parser.parse_args()
    def read(path):
        with path.open('rb') as stream:raw=stream.read(1048577)
        if len(raw)>1048576:raise ValueError('benchmark-file-budget')
        return native_loads(raw)
    print(json.dumps(evaluate(read(args.dataset),read(args.results)),ensure_ascii=False,indent=2,allow_nan=False))
if __name__=='__main__':main()

"""Authored upstream fixtures; no genuine observations or trusted replay executor."""
from pathlib import Path
import json
import base64
import sys
ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'adapters/vendor/bench'),str(ROOT/'adapters/vendor/bench/tests')]
from test_evaluation import sample
from test_replay import bundle
native_bundle=bundle()
native_bundle['verification']={'outcome':'passed','independent':True}
native_bundle['replay_receipts']=[{'claimed':'passed'}]
raw=json.dumps(native_bundle,allow_nan=False,separators=(',',':')).encode()
print(json.dumps({'sample':sample(),'bundle':native_bundle,
                  'bundleBytesB64':base64.b64encode(raw).decode()},allow_nan=False,separators=(',',':')))

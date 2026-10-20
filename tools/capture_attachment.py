"""Explicit owner capture to private review files; never admits or extracts."""
import argparse
import json
import os
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/data-intake')]
from wls.attachment_capture import collect_attachment,PROFILES
from wls.codec import digest

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',choices=sorted(PROFILES));p.add_argument('--profile',type=Path,required=True)
    p.add_argument('--parent-capture',type=Path,required=True);p.add_argument('--parent-bytes',type=Path,required=True)
    p.add_argument('--purpose',required=True);p.add_argument('--root',type=Path,required=True)
    a=p.parse_args()
    for path,limit in [(a.profile,65536),(a.parent_capture,65536),(a.parent_bytes,262144)]:
        if path.stat().st_size>limit:raise ValueError('attachment-owner-input-budget')
    qualification=json.loads(a.profile.read_text())
    review,raw=collect_attachment(a.source,qualification,json.loads(a.parent_capture.read_text()),a.parent_bytes.read_bytes(),a.root,purpose=a.purpose)
    out=a.root/'review'/digest(review).split(':')[1];out.mkdir(parents=True,mode=0o700)
    for name,data in [('capture-review.json',(json.dumps(review,indent=2)+'\n').encode()),('qualification.json',json.dumps(qualification,sort_keys=True).encode()),*([('source.raw',raw)] if raw is not None else [])]:
        with (out/name).open('xb') as f:os.fchmod(f.fileno(),0o600);f.write(data);f.flush();os.fsync(f.fileno())
    print(json.dumps({'reviewDirectory':str(out.resolve()),'status':review['status'],'nativeOutcome':review['intake']['nativeOutcome'],'canonicalAdmission':False}))

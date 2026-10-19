"""Bounded optional software-rendering smoke on an operator-prepared Xvfb/Mesa setup.

Does not download/install packages, activate physical GPUs or grant source access.
Pass absolute paths to an approved Xvfb binary and software Vulkan ICD JSON.
"""
import argparse
import json
import urllib.request
import os
from pathlib import Path
import secrets
import socket
import struct
import subprocess
import time

def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('--xvfb',required=True,type=Path)
    parser.add_argument('--software-icd',required=True,type=Path)
    parser.add_argument('--library-path',required=True,type=Path)
    parser.add_argument('--recorded-findings',action='store_true')
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    output=root/'local-results';output.mkdir(exist_ok=True)
    runtime=output/'runtime';runtime.mkdir(exist_ok=True)
    authority=output/'smoke.Xauthority'
    fields=[b'',b'94',b'MIT-MAGIC-COOKIE-1',secrets.token_bytes(16)]
    authority.write_bytes(struct.pack('>H',65535)+b''.join(struct.pack('>H',len(x))+x for x in fields));authority.chmod(0o600)
    env=os.environ.copy();env.update(DISPLAY='127.0.0.1:94',XAUTHORITY=str(authority),VK_ICD_FILENAMES=str(args.software_icd.resolve()),LD_LIBRARY_PATH=str(args.library_path.resolve()),XDG_RUNTIME_DIR=str(runtime),WGPU_BACKEND='vulkan')
    processes=[]
    try:
        if args.recorded_findings:
            (output/'recorded-findings.png').unlink(missing_ok=True)
        with (root/'docs/qualification/display.log').open('w') as display,(root/('docs/qualification/current/recorded-native-smoke.log' if args.recorded_findings else 'docs/qualification/native-smoke.log')).open('w') as log:
            processes.append(subprocess.Popen([str(args.xvfb.resolve()),':94','-screen','0','1440x900x24','-nolisten','unix','-nolisten','local','-listen','tcp','-auth',str(authority)],env=env,stdout=display,stderr=subprocess.STDOUT))
            processes.append(subprocess.Popen(['node','tools/recorded_fixture_server.mjs' if args.recorded_findings else 'services/query-api/server.mjs'],cwd=root,stdout=log,stderr=subprocess.STDOUT))
            for port in [6094,8173]:
                for _ in range(150 if args.recorded_findings else 30):
                    try:
                        with socket.create_connection(('127.0.0.1',port),.2):pass
                        break
                    except OSError:time.sleep(.1)
                else:raise RuntimeError('Local smoke service failed to start')
            if args.recorded_findings:
                manifest=json.loads((output/'recorded-ui-context.json').read_text());env['WLS_VIEW_CUTOFF']=manifest['viewCutoff']
                with urllib.request.urlopen('http://127.0.0.1:8173/v1/projection?product=corridor&cutoff='+manifest['viewCutoff'],timeout=5) as response:
                    if json.load(response)['admissionRef']!=manifest['projectionRef']:raise RuntimeError('Recorded fixture server identity mismatch')
            result=subprocess.run([str(root/'target/debug/wls-dashboard'),'--smoke-recorded-findings' if args.recorded_findings else '--smoke'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=60)
            if result.returncode:raise RuntimeError(f'Native smoke failed: exit {result.returncode}')
        for product in (['recorded-findings'] if args.recorded_findings else ['corridor','materials','procurement','public','supplier','geoai','geometry']):
            if not (output/f'{product}.png').is_file():raise RuntimeError('Screenshot capture incomplete')
        if args.recorded_findings:
            if 'RECORDED_SMOKE_PASSED:' not in (root/'docs/qualification/current/recorded-native-smoke.log').read_text():raise RuntimeError('Recorded findings walkthrough did not pass')
            print('PASS: recorded technical fixture -> native scoped findings; software rendering only');return
        print('PASS: three native synthetic products and four scientific fixture views; no hardware-performance/source/decision qualification')
    finally:
        for process in processes:process.terminate()
        for process in processes:
            try:process.wait(timeout=3)
            except subprocess.TimeoutExpired:process.kill();process.wait()
        authority.unlink(missing_ok=True)

if __name__=='__main__':run()

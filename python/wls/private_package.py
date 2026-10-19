"""Deterministic private source packaging; no installer, accounts or publication."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
import zipfile

MAX_FILES=4096
MAX_BYTES=64*1024*1024
def sha(raw):return 'sha256:'+hashlib.sha256(raw).hexdigest()
def source_revision(entries):
    return sha(json.dumps(entries,sort_keys=True,separators=(',',':')).encode())
def safe_path(root,name):
    path=PurePosixPath(name)
    if not name or path.is_absolute() or '\\' in name or any(p in ('..','.','') for p in path.parts) or str(path)!=name:raise ValueError('package-path')
    # Approved dot-named build inputs are explicit, never arbitrary secrets.
    workflow=len(path.parts)==3 and path.parts[:2]==('.github','workflows') and not path.parts[2].startswith('.') and path.suffix in ('.yml','.yaml')
    if any(p.startswith('.') for p in path.parts) and name not in ('.node-version','.python-version') and not workflow:raise ValueError('package-path')
    local=root.joinpath(*path.parts)
    if any(p.is_symlink() for p in [local,*local.parents] if p==root or root in p.parents):raise ValueError('package-symlink')
    if root not in local.resolve().parents or not local.is_file():raise ValueError('package-file')
    return local
def source_files(root,manifest):
    root=Path(root).resolve()
    if set(manifest)!={'schema','scope','revision','files'} or manifest['schema']!='wls.implementation-source-manifest.v1':raise ValueError('package-source-manifest')
    entries=manifest['files']
    if not isinstance(entries,list) or not 1<=len(entries)<=MAX_FILES or entries!=sorted(entries,key=lambda e:e['path']) or len({e['path'] for e in entries})!=len(entries):raise ValueError('package-membership')
    if source_revision(entries)!=manifest['revision']:raise ValueError('package-source-revision')
    data={};total=0
    for entry in entries:
        if set(entry)!={'path','sha256'}:raise ValueError('package-entry')
        file=safe_path(root,entry['path']);size=file.stat().st_size
        if size>MAX_BYTES or total+size>MAX_BYTES:raise ValueError('package-byte-budget')
        raw=file.read_bytes();total+=len(raw)
        if hashlib.sha256(raw).hexdigest()!=entry['sha256']:raise ValueError('package-source-integrity')
        data[entry['path']]=raw
    return data
def build(root,manifest,destination,*,notices=()):
    data=source_files(root,manifest);root=Path(root).resolve()
    for name in notices:
        raw=safe_path(root,name).read_bytes()
        if sum(map(len,data.values()))+len(raw)>MAX_BYTES or len(data)>=MAX_FILES:raise ValueError('package-byte-budget')
        data[name]=raw
    package_manifest={'schema':'wls.private-source-package.v1','source_revision':manifest['revision'],'source_files':manifest['files'],
      'files':[{'path':name,'digest':sha(raw),'size_bytes':len(raw)} for name,raw in sorted(data.items())],
      'scope':'Private source with locked dependencies; offline caches are provisioned separately. Not an installed binary, license clearance or release acceptance.',
      'public_deployment':False,'external_delivery':False}
    data['PRIVATE-PACKAGE-MANIFEST.json']=(json.dumps(package_manifest,ensure_ascii=False,sort_keys=True,indent=2)+'\n').encode()
    # Exclusive creation preserves previous package bytes/evidence on retries.
    with zipfile.ZipFile(destination,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
        for name,raw in sorted(data.items()):
            info=zipfile.ZipInfo(name,date_time=(1980,1,1,0,0,0));info.create_system=3
            info.external_attr=(stat.S_IFREG|0o644)<<16;info.compress_type=zipfile.ZIP_DEFLATED
            archive.writestr(info,raw,compresslevel=9)
    return verify(destination)
def verify(path):
    with zipfile.ZipFile(path) as archive:
        entries=archive.infolist();names=[i.filename for i in entries]
        if len(names)>MAX_FILES+1 or len(set(names))!=len(names) or sum(i.file_size for i in entries)>MAX_BYTES+1048576:raise ValueError('package-archive-budget')
        for i in entries:
            p=PurePosixPath(i.filename)
            if p.is_absolute() or '..' in p.parts or '\\' in i.filename or stat.S_ISLNK(i.external_attr>>16):raise ValueError('package-archive-path')
        manifest=json.loads(archive.read('PRIVATE-PACKAGE-MANIFEST.json'))
        if manifest.get('schema')!='wls.private-source-package.v1' or manifest.get('public_deployment') is not False or manifest.get('external_delivery') is not False:raise ValueError('package-authority')
        listed=manifest['files']
        source=manifest['source_files']
        if not 1<=len(source)<=MAX_FILES or source!=sorted(source,key=lambda e:e['path']) or len({e['path'] for e in source})!=len(source) or source_revision(source)!=manifest['source_revision']:raise ValueError('package-source-revision')
        by_name={e['path']:e for e in listed}
        if any(by_name.get(e['path'],{}).get('digest')!='sha256:'+e['sha256'] for e in source):raise ValueError('package-source-binding')
        if len({e['path'] for e in listed})!=len(listed) or set(names)!={e['path'] for e in listed}|{'PRIVATE-PACKAGE-MANIFEST.json'}:raise ValueError('package-archive-membership')
        for entry in listed:
            raw=archive.read(entry['path'])
            if len(raw)!=entry['size_bytes'] or sha(raw)!=entry['digest']:raise ValueError('package-archive-integrity')
    return {'schema':'wls.private-package-check.v1','status':'pass','source_revision':manifest['source_revision'],'files':len(listed),'archive_digest':sha(Path(path).read_bytes()),'release_accepted':False}

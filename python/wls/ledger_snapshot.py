"""Linux cold backups for the existing native Ledger; not a canonical store.

Trusted local operator only. No credential, rights grant or remote transfer.
A cooperative process lock protects a closed database; hashes do not authenticate
publishers or protect against an administrator modifying both data and trusted pins.
"""
import ctypes
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile

MAX_FILES = 10000
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 256 * 1024 * 1024
MAX_MANIFEST = 4 * 1024 * 1024
EXCLUDED = ['ownership.flock', 'ui-state/native-capability.json']
ROOT = Path(__file__).resolve().parents[2]


def digest(raw):
    return 'sha256:' + hashlib.sha256(raw).hexdigest()


def safe_path(path):
    path = Path(os.path.abspath(path))
    for part in (path, *path.parents):
        if part.is_symlink():
            raise ValueError('snapshot-symlink')
    return path


def read(path, maximum=MAX_FILE):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > maximum:
            raise ValueError('snapshot-file-budget-or-type')
        raw = stream.read(maximum + 1)
        if len(raw) > maximum:
            raise ValueError('snapshot-file-budget')
        return raw


def write(path, raw):
    with path.open('xb') as stream:
        os.chmod(path, 0o600)
        stream.write(raw)
        stream.flush()
        os.fsync(stream.fileno())


def sync_directory(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def inventory(root, excluded=()):
    directories, files, total = [], [], 0
    for parent, dirs, names in os.walk(root, followlinks=False):
        for name in sorted(dirs + names):
            path = Path(parent) / name
            relative = path.relative_to(root).as_posix()
            if relative in excluded:
                if path.is_symlink():
                    raise ValueError('snapshot-symlink')
                continue
            info = path.lstat()
            if stat.S_ISDIR(info.st_mode):
                directories.append(relative)
            elif stat.S_ISREG(info.st_mode):
                raw = read(path)
                total += len(raw)
                if total > MAX_TOTAL:
                    raise ValueError('snapshot-total-budget')
                files.append({'path': relative, 'size': len(raw), 'digest': digest(raw)})
            else:
                raise ValueError('snapshot-special-file')
            if len(directories) + len(files) > MAX_FILES:
                raise ValueError('snapshot-count-budget')
    return sorted(directories), sorted(files, key=lambda item: item['path'])


def validate_native_files(files):
    paths = {item['path'] for item in files}
    if not {'postgres/PG_VERSION', 'postgres/global/pg_control'} <= paths:
        raise ValueError('snapshot-native-database-required')


def copy_inventory(source, target, directories, files):
    target.mkdir(mode=0o700)
    for relative in directories:
        (target / relative).mkdir(mode=0o700)
    for item in files:
        raw = read(source / item['path'])
        if len(raw) != item['size'] or digest(raw) != item['digest']:
            raise ValueError('snapshot-content-changed')
        write(target / item['path'], raw)
    for relative in reversed(directories):
        sync_directory(target / relative)
    sync_directory(target)


def backup(source, destination):
    source, destination = safe_path(source), safe_path(destination)
    if destination == source or source in destination.parents:
        raise ValueError('snapshot-destination-inside-source')
    if not source.is_dir() or not destination.parent.is_dir():
        raise ValueError('snapshot-directory-required')
    # Same kernel flock used by ledger-owner.mjs; no native owner is replaced.
    fd = os.open(source / 'ownership.flock', os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError('snapshot-live-owner') from None
        if (source / 'owner.lock').exists():
            raise ValueError('snapshot-explicit-crash-recovery-required')
        directories, files = inventory(source, EXCLUDED)
        validate_native_files(files)
        destination.mkdir(mode=0o700)  # create-only; failed copies stay visibly incomplete
        copy_inventory(source, destination / 'data', directories, files)
        value = {'schema': 'wls.cold-ledger-backup.v1', 'platform': 'linux',
                 'excluded': EXCLUDED, 'directories': directories, 'files': files,
                 'scope': 'Exact closed native database/artifact bytes; no source or rights qualification.'}
        raw = (json.dumps(value, sort_keys=True, separators=(',', ':')) + '\n').encode()
        if len(raw) > MAX_MANIFEST:
            raise ValueError('snapshot-manifest-budget')
        write(destination / 'manifest.json', raw)
        sync_directory(destination)
        sync_directory(destination.parent)
        return {'manifestDigest': digest(raw), 'files': len(files), 'bytes': sum(row['size'] for row in files)}
    finally:
        os.close(fd)


def restore(source, destination, expected_digest):
    source, destination = safe_path(source), safe_path(destination)
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', expected_digest):
        raise ValueError('snapshot-trusted-manifest-digest-required')
    if destination == source or source in destination.parents or destination.exists():
        raise ValueError('snapshot-new-destination-required')
    if not destination.parent.is_dir():
        raise ValueError('snapshot-directory-required')
    raw = read(source / 'manifest.json', MAX_MANIFEST)
    if digest(raw) != expected_digest:
        raise ValueError('snapshot-manifest-digest')
    value = json.loads(raw)
    if set(value) != {'schema', 'platform', 'excluded', 'directories', 'files', 'scope'} or value['schema'] != 'wls.cold-ledger-backup.v1' or value['platform'] != 'linux' or value['excluded'] != EXCLUDED:
        raise ValueError('snapshot-manifest-contract')
    data = safe_path(source / 'data')
    directories, files = inventory(data)
    # Compare actual inventory before using manifest paths: no traversal/extras.
    if directories != value['directories'] or files != value['files']:
        raise ValueError('snapshot-inventory-mismatch')
    validate_native_files(files)
    if subprocess.check_output(['node', '--version'], timeout=5).strip() != b'v24.19.0':
        raise ValueError('snapshot-node-pin')
    staging = Path(tempfile.mkdtemp(prefix='.wls-restore-', dir=destination.parent))
    try:
        target = staging / 'ledger'
        copy_inventory(data, target, directories, files)
        completed = subprocess.run(['node', str(ROOT / 'tools/verify_ledger_restore.mjs'), str(target)],
                                   check=True, capture_output=True, timeout=60)
        verification = json.loads(completed.stdout)
        if verification.get('status') != 'verified-native-readback':
            raise ValueError('snapshot-native-verification')
        # Flush native shutdown writes before atomically publishing the directory.
        for parent, _, names in os.walk(target):
            for name in names:
                fd = os.open(Path(parent) / name, os.O_RDONLY | os.O_NOFOLLOW)
                try:
                    os.fsync(fd)
                finally:
                    os.close(fd)
            sync_directory(parent)
        libc = ctypes.CDLL(None, use_errno=True)
        rename = libc.renameat2
        rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
        rename.restype = ctypes.c_int
        if rename(-100, os.fsencode(target), -100, os.fsencode(destination), 1) != 0:
            raise OSError(ctypes.get_errno(), 'snapshot-create-only-publication')
        sync_directory(destination.parent)
        return {'manifestDigest': expected_digest, 'verification': verification,
                'scope': 'Local cold restore with native readback; not independent disaster recovery or admission.'}
    finally:
        shutil.rmtree(staging)

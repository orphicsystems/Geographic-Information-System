import sys,json
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.ledger_snapshot import backup,restore,digest

def test_empty_or_partial_backup_does_not_publish_restore(tmp_path):
    source=tmp_path/'source';source.mkdir()
    with pytest.raises(ValueError,match='native-database'):
        backup(source,tmp_path/'backup')
    assert not (tmp_path/'backup').exists()
    with pytest.raises(FileNotFoundError):
        restore(source,tmp_path/'restored','sha256:'+'a'*64)
    assert not (tmp_path/'restored').exists()

def test_manifest_paths_cannot_escape_or_hide_extra_files(tmp_path):
    source=tmp_path/'backup';(source/'data').mkdir(parents=True)
    (source/'data'/'extra').write_text('unlisted')
    value={'schema':'wls.cold-ledger-backup.v1','platform':'linux','excluded':['ownership.flock','ui-state/native-capability.json'],
           'directories':[],'files':[{'path':'../escaped','size':0,'digest':'sha256:'+'0'*64}],'scope':'synthetic test'}
    raw=json.dumps(value).encode();(source/'manifest.json').write_bytes(raw)
    with pytest.raises(ValueError,match='inventory-mismatch'):
        restore(source,tmp_path/'restored',digest(raw))
    assert not (tmp_path/'restored').exists()
    assert not (tmp_path/'escaped').exists()

def test_symlink_root_and_nested_destination_are_refused(tmp_path):
    source=tmp_path/'source';source.mkdir();link=tmp_path/'link';link.symlink_to(source,target_is_directory=True)
    with pytest.raises(ValueError,match='symlink'):
        backup(link,tmp_path/'backup')
    with pytest.raises(ValueError,match='inside-source'):
        backup(source,source/'nested')

def test_interrupted_backup_is_incomplete_and_never_overwrites_source(tmp_path,monkeypatch):
    from wls import ledger_snapshot as module
    source=tmp_path/'source';(source/'postgres/global').mkdir(parents=True)
    (source/'postgres/PG_VERSION').write_bytes(b'synthetic packaging-only database marker')
    control=source/'postgres/global/pg_control';control.write_bytes(b'original synthetic control')
    archive=tmp_path/'backup';original=module.write
    def fail_manifest(path,raw):
        if path.name=='manifest.json':
            raise OSError('injected storage exhaustion before commit marker')
        return original(path,raw)
    monkeypatch.setattr(module,'write',fail_manifest)
    with pytest.raises(OSError,match='storage exhaustion'):
        backup(source,archive)
    assert control.read_bytes()==b'original synthetic control'
    assert not (archive/'manifest.json').exists()
    with pytest.raises(FileNotFoundError):
        restore(archive,tmp_path/'restored','sha256:'+'a'*64)
    assert not (tmp_path/'restored').exists()

def test_crashed_owner_requires_existing_explicit_recovery_first(tmp_path):
    source=tmp_path/'source';source.mkdir();(source/'owner.lock').mkdir()
    with pytest.raises(ValueError,match='explicit-crash-recovery'):
        backup(source,tmp_path/'backup')
    assert (source/'owner.lock').exists()
    assert not (tmp_path/'backup').exists()

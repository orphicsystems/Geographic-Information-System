import hashlib,json,sys,zipfile
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.private_package import build,verify,source_revision,source_files,safe_path
def fixture(tmp_path):
    root=tmp_path/'source';root.mkdir();(root/'module.py').write_text('print("author-created package fixture")\n')
    entries=[{'path':'module.py','sha256':hashlib.sha256((root/'module.py').read_bytes()).hexdigest()}]
    return root,{'schema':'wls.implementation-source-manifest.v1','scope':'test fixture','revision':source_revision(entries),'files':entries}
def test_package_is_deterministic_create_only_and_byte_verified(tmp_path):
    root,manifest=fixture(tmp_path);a=tmp_path/'first.zip';b=tmp_path/'second.zip'
    first=build(root,manifest,a);second=build(root,manifest,b)
    assert a.read_bytes()==b.read_bytes() and first==second and not first['release_accepted']
    with pytest.raises(FileExistsError):build(root,manifest,a)
    (root/'module.py').write_text('changed')
    with pytest.raises(ValueError,match='integrity'):source_files(root,manifest)
@pytest.mark.parametrize('name',['../secret','/etc/passwd','a/../secret','folder\\file','.env','folder//file','.github/workflows/../../secret','.github/workflows/.env'])
def test_package_refuses_unsafe_source_paths(tmp_path,name):
    root,manifest=fixture(tmp_path)
    with pytest.raises(ValueError):safe_path(root,name)
def test_package_refuses_symlinks_and_changed_archive_bytes(tmp_path):
    root,manifest=fixture(tmp_path);(root/'link.py').symlink_to(root/'module.py')
    with pytest.raises(ValueError,match='symlink'):safe_path(root,'link.py')
    archive=tmp_path/'package.zip';build(root,manifest,archive)
    # Rebuild with altered source but the unchanged retained package manifest.
    with zipfile.ZipFile(archive) as old:contents={n:old.read(n) for n in old.namelist()}
    contents['module.py']=b'changed'
    other=tmp_path/'changed.zip'
    with zipfile.ZipFile(other,'x') as out:
        for n,b in contents.items():out.writestr(n,b)
    with pytest.raises(ValueError,match='integrity'):verify(other)


def test_runtime_and_map_metadata_change_frozen_revision_and_travel_in_source_package(tmp_path):
    import subprocess
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
    from freeze_source_manifest import freeze
    root = tmp_path / 'checkout'
    root.mkdir()
    subprocess.run(['git', 'init', '--quiet', str(root)], check=True)
    (root / 'apps').mkdir()
    (root / 'apps/example.py').write_text('fixture = True\n')
    (root / 'docs/qualification').mkdir(parents=True)
    names = ['docs/reference-inventory/vendored-runtime.json',
             'docs/followup/reference-inventory/vendored-runtime.json',
             'docs/map-workbench/github-review-pins.json',
             'docs/map-workbench/runtime-selection.json']
    for name in names:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('[{"fixture": "original selection metadata"}]\n')
    manifest = freeze(root)
    for name in names:
        assert name in {entry['path'] for entry in manifest['files']}
        (root / name).write_text('[{"fixture": "changed runtime selection metadata"}]\n')
        with pytest.raises(ValueError, match='source-integrity'):
            source_files(root, manifest)
        changed = freeze(root)
        assert changed['revision'] != manifest['revision']
        manifest = changed
    archive = tmp_path / 'source.zip'
    receipt = build(root, manifest, archive)
    assert receipt['source_revision'] == manifest['revision']
    with zipfile.ZipFile(archive) as packaged:
        for name in names:
            assert packaged.read(name) == (root / name).read_bytes()

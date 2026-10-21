"""Status index, licence bytes, and source-rights records. Not a CI run."""
from collections import Counter
from pathlib import Path
import ast
import json

ROOT = Path(__file__).resolve().parents[1]


def heading(path):
    text = path.read_text(errors='replace')
    head = '\n'.join(text.splitlines()[:12])
    if 'GNU AFFERO GENERAL PUBLIC LICENSE' in head:
        return 'AGPL-3.0'
    if 'GNU GENERAL PUBLIC LICENSE' in head:
        return 'GPL-3.0'
    if 'Apache License' in head:
        return 'Apache-2.0'
    if 'Mozilla Public License' in head:
        return 'MPL-2.0'
    if 'MIT License' in head:
        return 'MIT'
    raise AssertionError(head)


def test_license_inventory_matches_vendored_bytes():
    inventory = json.loads((ROOT / 'docs/qualification/license-inventory.json').read_text())
    assert inventory['rootLicense'] == 'not-chosen'
    names = {row['name']: row['classification'] for row in inventory['components']}
    assert names['FrameMapper'] == 'GPL-3.0'
    assert names['NCP'] == 'AGPL-3.0' and names['Recompiler'] == 'AGPL-3.0'
    assert names['Ledger'] == 'unlicensed-unknown' and names['SCOUT'] == 'unlicensed-unknown'
    for row in inventory['components']:
        if row['licenseFile']:
            assert heading(ROOT / row['licenseFile']) == row['classification']
        else:
            assert list((ROOT / row['path']).glob('LICENSE*')) == []
            assert row['classification'] == 'unlicensed-unknown'
    lock = [line for line in (ROOT / 'requirements.hashed.lock').read_text().splitlines() if line.strip()]
    wheels = json.loads((ROOT / 'docs/qualification/current/wheelhouse.json').read_text())['wheels']
    assert inventory['wheelPins']['requirements.hashed.lock'] == len(lock) == 14
    assert inventory['wheelPins']['wheelhouse.json'] == len(wheels) == 13
    prose = (ROOT / 'docs/qualification/toolchain-and-licenses.md').read_text()
    assert 'no code vendored' not in prose
    assert 'not AGPL' in prose and 'unlicensed/unknown' in prose
    note = inventory['frameMapperAuditNote']
    assert 'GNU GENERAL PUBLIC LICENSE' in note and 'section 13' in note
    for name in ('FrameMapper', 'NCP', 'Recompiler'):
        origin = next(row for row in inventory['components'] if row['name'] == name)['documentedOrigin']
        assert origin['repository'].startswith('https://github.com/notationsystems/')
        assert origin['ownershipConfirmation'] == 'owner-decision'
        assert origin['record'] == 'docs/reference-inventory/planned-manifest.json'
    for name in ('Ledger', 'SCOUT'):
        row = next(item for item in inventory['components'] if item['name'] == name)
        assert row['licenseFile'] is None
        assert 'No LICENSE' in row['licenceSearch']
        root = ROOT / row['path']
        found = [path for path in root.rglob('*') if path.name.lower() in {'license', 'licence', 'copying', 'notice'}]
        assert found == []


def test_status_index_and_checkpoint_label():
    index = json.loads((ROOT / 'docs/status/current.json').read_text())
    assert index['role'] == 'current-status-index'
    assert index['branch'] == 'cursor/tradewind-profile-status-c7b8'
    assert index['baseCommit'] == 'b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81'
    assert index['ciClaimed'] is False
    assert index['handoverBranch'] == 'codex/project-work-order-2026-10-20'
    assert index['pilotDecision']['basis'] == 'Chairman decision. Not an audit inference.'
    verification = json.loads((ROOT / index['frozenManifest']['verification']).read_text())
    assert index['frozenManifest']['pythonTests'] == verification['pythonTests'] == 818
    assert index['frozenManifest']['nodeTests'] == verification['nodeTests'] == 1022
    assert index['frozenManifest']['rustTests'] == verification['rustTests'] == 108
    gates = json.loads((ROOT / 'docs/qualification/current/release-gate.json').read_text())['gates']
    counts = Counter(gate['status'] for gate in gates)
    assert index['releaseGateCheckpoint']['openGates'] == counts['open'] == 83
    assert index['releaseGateCheckpoint']['passGates'] == counts['pass'] == 33
    families = {}
    for name, path in (('T', 'docs/task-ledger.json'), ('F', 'docs/followup/acceptance.json'), ('M', 'docs/map-workbench/acceptance.json')):
        families[name] = dict(Counter(row['status'] for row in json.loads((ROOT / path).read_text())['tasks']))
    assert index['ledgerCounts']['byFamily'] == families
    assert index['ledgerCounts']['recordedPasses'] == 27
    assert index['ledgerCounts']['tasks'] == 104
    ledger = json.loads((ROOT / 'docs/task-ledger.json').read_text())
    tasks = {row['task']: row for row in ledger['tasks']}
    assert tasks['T02']['status'] == 'pass' and tasks['T02']['reReview']['currentAcceptance'] is False
    assert tasks['T03']['status'] == 'pass' and tasks['T03']['reReview']['topic'] == 'pilot-scope'
    readme = (ROOT / 'README.md').read_text()
    assert readme.index('docs/status/current.md') < readme.index('docs/qualification/report.md')
    assert 'Checkpoint' in (ROOT / 'docs/qualification/report.md').read_text().splitlines()[0]
    assert '464/284/246' in (ROOT / 'docs/qualification/report.md').read_text().splitlines()[0]
    for run in index['localRuns']:
        assert run['ci'] is False and len(run['commit']) == 40


def test_continuation_lease_fields_stay_and_stale_labels_move():
    state = json.loads((ROOT / 'tasks/continuation-state.json').read_text())
    assert state['active_run'] == 'codex-full-continuation-03152a33c8fd'
    assert state['lease_until'] == '2026-10-20T23:33:26.755280Z'
    assert state['automatic_task_id'] == '6ad613b54bfc8191902fea57dbbc0e19'
    assert state['automatic_schedule'] == 'Existing hourly schedule retained; enabled and prompt updated to consult the full-order audit. No guaranteed next-run time was returned.'
    assert state['last_implementation_checkpoint'] == '13207eb4a8481f0f1e8c991a51725c252c7f15bd'
    assert state['last_implementation_checkpoint'] != 'b0b4f81858f11404add594e013d9fc8c5bcea138'
    assert state['last_draft_checkpoint']['status'] == 'merged'
    assert state['last_draft_checkpoint']['historicalStatus'] == 'unmerged-review-draft'
    assert state['last_draft_checkpoint']['mergedAs'] == 'b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81'


def test_seaway_privacy_policy_and_comtrade_plan_do_not_delete_bytes():
    register = json.loads((ROOT / 'source-registry/rights-register.json').read_text())
    rows = {row['sourceId']: row for row in register['entries']}
    seaway = rows['seaway-terms']
    assert seaway['documentClass'] == 'privacy-policy'
    assert seaway['reuseTerms'] == 'UNVERIFIED'
    assert seaway['url'] == 'https://greatlakes-seaway.com/en/privacy-policy/'
    import sys
    sys.path.insert(0, str(ROOT / 'python'))
    from wls.source_transport import ENDPOINTS
    assert ENDPOINTS['seaway-terms'].url == seaway['url']
    comtrade = rows['comtrade-preview']
    assert comtrade['redistribution'] == 'UNVERIFIED'
    for path in comtrade['paths']:
        assert (ROOT / path).is_file()
    plan = (ROOT / comtrade['remediationPlan']).read_text()
    assert 'Not executed' in plan and 'Deleting the committed bytes' in plan
    assert 'Rewriting git history' in plan


def test_lease_proposal_offers_a_path_without_branch_protection():
    text = (ROOT / 'docs/governance/continuation-lease-proposal.md').read_text()
    assert 'codex/*' in text
    assert '403' in text and 'GitHub Pro' in text
    assert 'owner decision' in text
    assert 'does not alter repository settings' in text
    assert 'hourly schedule' in text
    assert 'dd38f000707e068369de430ddb688f34b951121c' in text
    assert 'git diff main origin/codex/bounded-attachment-draft' in text
    assert 'does not edit those lease fields' in text


def _assignment(path, name):
    for node in ast.parse((ROOT / path).read_text()).body:
        if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == name for target in node.targets):
            return ast.literal_eval(node.value)
    raise AssertionError(name)


def test_status_record_corrections_match_the_files():
    index = json.loads((ROOT / 'docs/status/current.json').read_text())
    records = index['verifiedRecords']
    assert records['frameMapperLicense']['classification'] == 'GPL-3.0'
    assert len(_assignment('python/wls/ncp.py', 'OPERATIONS')) == records['ncpOperations']['count'] == 24
    assert len(_assignment('python/wls/scientific_worker.py', 'OPERATIONS')) == records['ncpOperations']['optionalScientificCount'] == 8
    gates = (ROOT / 'docs/integration-gates.md').read_text()
    assert 'registers 24 operations' in gates
    assert 'counted fourteen' in gates
    report = (ROOT / 'docs/qualification/report.md').read_text().splitlines()[0]
    assert '17 core registered operations' in report and '23' in report
    architecture = (ROOT / 'docs/architecture.md').read_text()
    assert '602b3ea912b298a6e2216b7c1592d4c1ff5755ea' in architecture
    assert 'is not the current baseline' in architecture
    assert 'b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81' in architecture
    operations = (ROOT / 'docs/operations.md').read_text()
    assert '--require-hashes -r requirements.hashed.lock' in operations
    assert 'pip install -r requirements.lock' not in operations
    assert '--require-hashes -r requirements.hashed.lock' in (ROOT / 'docs/runbook.md').read_text()
    packs = (ROOT / 'docs/source-packs.md').read_text()
    assert '[site terms](https://greatlakes-seaway.com/en/privacy-policy/)' not in packs
    assert '[privacy policy](https://greatlakes-seaway.com/en/privacy-policy/)' in packs
    continuation = (ROOT / 'tasks/continuation.md').read_text()
    assert 'pypdf==6.21.1' in continuation
    assert 'PDF remains explicitly not enabled' not in continuation
    assert 'Draft PR #1 is open' not in continuation

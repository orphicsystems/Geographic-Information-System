import sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.rights import evaluate,ACTIONS
def profile():return {'allowedProducts':['corridor'],'gates':{a:{'state':'allowed','reviewedTermsRef':'fixture-terms:v1','reviewer':'fixture-reviewer:1','rightsVersion':'fixture-rights:v1','reviewedAt':'2026-10-18T08:00:00Z','effectiveFrom':'2026-10-18T08:00:00Z','expiresAt':'2026-10-19T08:00:00Z'} for a in ACTIONS}}
@pytest.mark.parametrize('action',sorted(ACTIONS))
def test_actions_evaluate_independently(action):
    p=profile();p['gates'][action]['state']='unknown';assert not evaluate(p,action,'corridor','2026-10-18T12:00:00Z')['allowed']
    for other in ACTIONS-{action}:assert evaluate(p,other,'corridor','2026-10-18T12:00:00Z')['allowed']
def test_expiry_equality_and_future_review_fail_closed():
    p=profile();assert evaluate(p,'access','corridor','2026-10-19T08:00:00Z')['reason']=='expired'
    assert evaluate(p,'access','corridor','2026-10-18T07:59:59Z')['reason']=='not-yet-qualified'
def test_unknown_profile_does_not_grant_permission():
    assert not evaluate({},'access','corridor','2026-10-18T12:00:00Z')['allowed']
    assert not evaluate(profile(),'redistribution','materials','2026-10-18T12:00:00Z')['allowed']
def test_incomplete_and_naive_clock_refuse():
    p=profile();p['gates']['access']['reviewedTermsRef']=None
    assert evaluate(p,'access','corridor','2026-10-18T12:00:00Z')['reason']=='incomplete-qualification'
    assert not evaluate(profile(),'access','corridor','2026-10-18T12:00:00')['allowed']

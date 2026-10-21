import importlib.util
from pathlib import Path
import pytest
spec=importlib.util.spec_from_file_location('evaluation',Path(__file__).resolve().parents[1]/'tools/evaluate_decision_workflow.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def test_empty_is_missing_not_zero_or_success():
    result=m.evaluate({'baseline':m.BASELINE,'mode':'human-observations','cases':[]})
    assert result['meanPairedSecondsSaved'] is None
    assert result['exactReplayRate']['value'] is None
    assert result['missingInputs']

def test_synthetic_adjudications_have_explicit_denominators_and_negative_savings():
    row=dict(id='synthetic',evaluator='synthetic-only',corpusDigest='fixture',cutoff='fixture',adjudicationRef='fixture',
        baselineSeconds=10,wlsSeconds=12,consequentialTruth=['a','b'],detectedChanges=['a','c'],
        assertedLinks=['x','y'],falseLinks=['y'],claims=['1','2'],supportedClaims=['1'],
        originalResultDigest='sha256:'+'a'*64,replayedResultDigest='sha256:'+'b'*64)
    doc={'baseline':m.BASELINE,'mode':'synthetic-contract-test','cases':[row]}
    result=m.evaluate(doc)
    assert result['meanPairedSecondsSaved']==-2
    for key in ('changePrecision','changeRecall','falseEntityLinkRate','citationCoverage'):
        assert result[key]['value']==0.5
    assert result['exactReplayRate']['value']==0
    row['falseLinks']=['not-asserted']
    with pytest.raises(ValueError,match='subset'):m.evaluate(doc)

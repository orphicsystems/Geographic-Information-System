import pytest
from wls.manifests import build, wire, semantic_identity, SEMANTIC_FIELDS
from wls.codec import digest


def make(rows):
    return build('eligible-records', rows, ordering_profile='wls.record-id-revision-order.v1', order_key=lambda r: (r['id'], r['revision']))


def test_empty_and_stable_tree_and_parallel_revisions():
    empty = make([])
    assert empty['root']['leafCount'] == 1 and empty['root']['totalEntryCount'] == 0
    rows = [{'id': f'id:{i:05}', 'revision': 'r:1'} for i in range(1025)]
    a, b = make(rows), make(list(reversed(rows)))
    assert a == b and a['root']['leafCount'] == 3 and a['root']['treeHeight'] == 1
    for ref, block in a['blocks'].items(): assert digest(block) == ref
    assert make([{'id': 'x', 'revision': '1'}, {'id': 'x', 'revision': '2'}])['root']['totalEntryCount'] == 2
    with pytest.raises(ValueError, match='duplicate'): make(rows + rows[:1])


def test_wire_and_both_byte_budgets():
    assert wire({'é': '\u2028', 'a': True}) == '{"a":true,"é":"\u2028"}'.encode()
    with pytest.raises(ValueError): wire({'x': 1.0})
    with pytest.raises(ValueError): wire({'x': '\ud800'})
    a = make([{'id': str(i), 'revision': 'r', 'text': '\x00' * 60000} for i in range(3)])
    assert a['root']['leafCount'] == 3  # JSON escaping, not canonical bytes, constrains chunks
    with pytest.raises(ValueError, match='single-entry-size'):
        make([{'id': 'x', 'revision': 'r', 'text': 'x' * 524288}])


def test_semantic_identity_excludes_execution_and_access_metadata():
    value = {k: None for k in SEMANTIC_FIELDS}; value['schema'] = 'wls.semantic-projection.v1'
    before = semantic_identity(value)
    with pytest.raises(ValueError): semantic_identity({**value, 'buildTime': 'future'})
    assert semantic_identity(value) == before

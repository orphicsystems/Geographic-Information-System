import pytest
from wls.spectral import solve, PROFILE


def payload(nodes, pairs, q=2):
    return dict(schema='wls.spectral-request.v1',profile_ref=PROFILE,snapshot_ref='snapshot:fixture',node_refs=nodes,
                edges=[dict(source=s,target=t,relation_type='links',record_ref=f'edge:{i}') for i,(s,t) in enumerate(pairs)],relation_type='links',mode_count=q)


def test_path_isolates_parallel_support_and_permutation():
    p=payload(['d','c','b','a','isolated'],[('a','b'),('b','c'),('c','d'),('a','b'),('a','a')])
    r=solve(p);assert not r['retrieval_branch_enabled'];assert len(r['lineage_refs'])==5
    nontrivial=next(c for c in r['components'] if not c['isolated'])
    assert nontrivial['eigenvalues']==pytest.approx([2-2**.5,2],abs=1e-10)
    assert nontrivial['validation']['normalized_residual']<1e-8
    p['node_refs'].reverse();assert solve(p)['components']==r['components']


def test_degenerate_boundary_and_unresolved_edges_refuse():
    with pytest.raises(ValueError,match='degenerate-boundary'):
        solve(payload(['a','b','c','d'],[('a','b'),('b','c'),('c','d'),('d','a')],q=1))
    with pytest.raises(ValueError,match='unresolved-edge'):
        solve(payload(['a','b'],[('a','missing')]))


def test_sparse_path_independent_residual():
    nodes=[f'n:{i:03}' for i in range(257)]
    r=solve(payload(nodes,list(zip(nodes,nodes[1:])),q=3))
    c=r['components'][0];assert c['backend']=='scipy.sparse.linalg.eigsh'
    assert len(c['eigenvalues'])==3 and c['validation']['orthogonality']<1e-8


def test_reference_uses_existing_ncp_occurrence_and_reopens_without_solve(monkeypatch):
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording, execute, reopen
    p=payload(['a','b','c'],[('a','b'),('b','c')],q=1)
    registry=bind_ncp()
    run=domain_recording(p,['fixture:eligible-graph'],mode='synthetic-main')
    execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.spectral-reference.v1',p)
    assert execution['status']=='completed',execution
    assert result['data']['nativeOutput']['retrieval_branch_enabled'] is False
    monkeypatch.setattr('wls.spectral.solve',lambda _: (_ for _ in ()).throw(AssertionError('unexpected recompute')))
    assert reopen(execution,result)['result_id']==result['result_id']

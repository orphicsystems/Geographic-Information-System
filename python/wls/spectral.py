"""Bounded SciPy CPU reference. Not enabled as a retrieval branch.

Input is an immutable, already eligible graph snapshot. This module has no
network, Ledger write or graph-service credentials. Unit affinities only.
"""
import math
from .codec import digest

PROFILE = 'wls.scipy-unit-combinatorial-reference.v1'


def solve(payload):
    if set(payload) != {'schema','profile_ref','snapshot_ref','node_refs','edges','relation_type','mode_count'}:
        raise ValueError('spectral-fields')
    if payload['schema'] != 'wls.spectral-request.v1' or payload['profile_ref'] != PROFILE:
        raise ValueError('spectral-profile')
    nodes, edges, q = payload['node_refs'], payload['edges'], payload['mode_count']
    if type(nodes) is not list or not 1 <= len(nodes) <= 5000 or len(set(nodes)) != len(nodes) or any(type(n) is not str or not n or len(n)>256 for n in nodes):
        raise ValueError('spectral-nodes')
    if type(q) is not int or not 1 <= q <= 16 or type(edges) is not list or len(edges) > 25000:
        raise ValueError('spectral-budget')
    if type(payload['snapshot_ref']) is not str or not payload['snapshot_ref'] or type(payload['relation_type']) is not str or not payload['relation_type']:
        raise ValueError('spectral-binding')
    import numpy as np
    import scipy
    from scipy.linalg import eigh
    from scipy.sparse import csr_matrix, diags
    from scipy.sparse.csgraph import connected_components
    from scipy.sparse.linalg import eigsh, ArpackNoConvergence
    nodes = sorted(nodes, key=lambda n:n.encode('utf-8')); positions = {n:i for i,n in enumerate(nodes)}
    pairs, lineage = set(), []
    for e in edges:
        if type(e) is not dict or set(e) != {'source','target','relation_type','record_ref'} or e['relation_type'] != payload['relation_type']:
            raise ValueError('spectral-relation-scope')
        if e['source'] not in positions or e['target'] not in positions or type(e['record_ref']) is not str or not e['record_ref']:
            raise ValueError('spectral-unresolved-edge')
        lineage.append(e['record_ref'])
        s,t=positions[e['source']],positions[e['target']]
        if s!=t:pairs.add((min(s,t),max(s,t)))
    if len(set(lineage)) != len(lineage): raise ValueError('spectral-edge-identity')
    rows, cols = [], []
    for s,t in sorted(pairs): rows.extend((s,t)); cols.extend((t,s))
    adjacency=csr_matrix((np.ones(len(rows)),(rows,cols)),shape=(len(nodes),len(nodes)),dtype=np.float64)
    count, labels=connected_components(adjacency,directed=False)
    results=[]
    for component in range(count):
        indices=np.flatnonzero(labels==component); n=len(indices)
        if n==1:
            results.append({'node_refs':[nodes[indices[0]]], 'eigenvalues':[], 'eigenvectors':[], 'isolated':True});continue
        a=adjacency[indices][:,indices]; lap=diags(np.asarray(a.sum(axis=1)).ravel())-a
        norm=float(np.max(np.asarray(abs(lap).sum(axis=1))))
        symmetry=float(np.max(np.asarray(abs(lap-lap.T).sum(axis=1))))
        if not math.isfinite(norm) or symmetry > 1e-12 * max(norm,1):raise ValueError('spectral-symmetry')
        wanted=min(q,n-1)
        if n<=256:
            values,vectors=eigh(lap.toarray(),check_finite=True,driver='evr'); backend='scipy.linalg.eigh'
        else:
            # Include constant and a neighboring mode so a cut cannot silently
            # bisect a repeated eigenvalue cluster.
            k=min(wanted+2,n-1)
            v0=np.random.default_rng(0).standard_normal(n);v0/=np.linalg.norm(v0)
            try:values,vectors=eigsh(lap,k=k,which='SA',v0=v0,tol=1e-11,maxiter=5000)
            except ArpackNoConvergence as error:raise ValueError('spectral-nonconvergence') from error
            order=np.argsort(values);values=values[order];vectors=vectors[:,order];backend='scipy.sparse.linalg.eigsh'
        if not np.isfinite(values).all() or not np.isfinite(vectors).all():raise ValueError('spectral-nonfinite')
        gram=vectors.T@vectors
        orthogonality=float(np.max(np.abs(gram-np.eye(len(values)))))
        residual=lap@vectors-vectors*values
        absolute=float(np.max(np.linalg.norm(residual,axis=0)))
        relative=float(np.max(np.linalg.norm(residual,axis=0)/(max(norm,1)+np.abs(values))))
        if orthogonality>1e-8 or relative>1e-8 or absolute>1e-8*max(norm,1):raise ValueError('spectral-residual')
        if abs(values[0])>1e-8 or abs(abs(float(np.sum(vectors[:,0])))/math.sqrt(n)-1)>1e-8:raise ValueError('spectral-constant-mode')
        if wanted+1<len(values) and abs(values[wanted+1]-values[wanted]) <= 1e-8*max(1,abs(values[wanted])):
            raise ValueError('spectral-degenerate-boundary')
        selected=vectors[:,1:wanted+1].copy()
        # Stable sign for simple modes; repeated internal modes remain a subspace,
        # never asserted to have a unique basis across BLAS implementations.
        for j in range(selected.shape[1]):
            pivot=int(np.argmax(np.abs(selected[:,j])))
            if selected[pivot,j]<0:selected[:,j]*=-1
        results.append({'node_refs':[nodes[i] for i in indices], 'eigenvalues':values[1:wanted+1].tolist(),
                        'eigenvectors':selected.tolist(),'isolated':False,'backend':backend,
                        'validation':{'orthogonality':orthogonality,'absolute_residual':absolute,'normalized_residual':relative}})
    return {'schema':'wls.spectral-reference-result.v1','profile_ref':PROFILE,'snapshot_ref':payload['snapshot_ref'],
            'input_digest':digest(payload),'numpy_version':np.__version__,'scipy_version':scipy.__version__,
            'components':results,'lineage_refs':sorted(lineage),'retrieval_branch_enabled':False,
            'basis_semantics':'orthonormal subspace; repeated internal modes do not have a unique basis'}

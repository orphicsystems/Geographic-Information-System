"""D1 deterministic bounded manifests; payloads are immutable Ledger candidates.

Wire profile deliberately permits only null/bool/strings/safe integers/lists/maps.
UTF-8, sorted UTF-8 object keys, no whitespace, literal Unicode, no floats. This
subset has identical JSON bytes in Python, Rust and JavaScript implementations.
Semantic identity continues to use the existing WLS canonical digest codec.
"""
import json
from .codec import canonical, digest, SAFE

PROFILE = 'wls.manifest-chunk-profile.v1'
KINDS = frozenset(('eligible-records', 'prerequisite-edges', 'ontology-revisions',
                  'historical-policy-revisions', 'identity-adjudications', 'semantic-coverage'))
LIMIT = 512 * 1024


def wire(value):
    def check(v):
        if v is None or type(v) in (bool, str):
            if isinstance(v, str): v.encode('utf-8', errors='strict')
            return
        if type(v) is int and abs(v) <= SAFE: return
        if type(v) is list:
            for x in v: check(x)
            return
        if type(v) is dict and all(type(k) is str for k in v):
            for k, x in v.items(): check(k); check(x)
            return
        raise ValueError('manifest-wire-type')
    check(value)
    canonical(value)  # shared depth and numeric bounds
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def _fits(value):
    return len(canonical(value)) <= LIMIT and len(wire(value)) <= LIMIT


def build(kind, entries, *, ordering_profile, order_key):
    """Caller supplies a registered typed ordering; duplicate keys are refused.

    Keys must be tuples of UTF-8 strings or safe integers with consistent types
    per position. Returning blocks does not confer Ledger admission authority.
    """
    if kind not in KINDS or not isinstance(ordering_profile, str) or not ordering_profile:
        raise ValueError('manifest-profile')
    if type(entries) is not list or len(entries) > 1_000_000:
        raise ValueError('manifest-entry-budget')
    typed = []
    signature = None
    for entry in entries:
        wire(entry)
        key = order_key(entry)
        if type(key) is not tuple or not key: raise ValueError('manifest-order-key')
        sig = tuple(type(k) for k in key)
        if any(type(k) not in (str, int) or type(k) is int and abs(k) > SAFE for k in key):
            raise ValueError('manifest-order-key')
        if signature is not None and signature != sig: raise ValueError('manifest-order-type')
        signature = sig
        typed.append((tuple(k.encode('utf-8') if type(k) is str else k for k in key), entry))
    typed.sort(key=lambda x: x[0])
    if any(a[0] == b[0] for a, b in zip(typed, typed[1:])): raise ValueError('manifest-duplicate-key')
    ordered = [entry for _, entry in typed]
    blocks = {}
    base = dict(codec='wls-canonical-v1', profile=PROFILE, kind=kind)
    leaves, cursor = [], 0
    while cursor < len(ordered) or not leaves:
        chunk = []
        while cursor < len(ordered) and len(chunk) < 512:
            trial = dict(schema='wls.manifest-leaf.v1', **base, chunkIndex=len(leaves), entries=chunk + [ordered[cursor]])
            if not _fits(trial):
                if not chunk: raise ValueError('manifest-single-entry-size')
                break
            chunk.append(ordered[cursor]); cursor += 1
        leaf = dict(schema='wls.manifest-leaf.v1', **base, chunkIndex=len(leaves), entries=chunk)
        ref = digest(leaf); blocks[ref] = leaf
        leaves.append(dict(digest=ref, entryCount=len(chunk)))
    level, children = 0, leaves
    while len(children) > 1:
        level += 1
        if level > 8: raise ValueError('manifest-tree-height')
        parents = []
        for start in range(0, len(children), 128):
            group = children[start:start + 128]
            node = dict(schema='wls.manifest-node.v1', **base, level=level, nodeIndex=len(parents), children=group)
            if not _fits(node): raise ValueError('manifest-node-size')
            ref = digest(node); blocks[ref] = node
            parents.append(dict(digest=ref, entryCount=sum(c['entryCount'] for c in group)))
        children = parents
    root = dict(schema='wls.manifest-root.v1', **base, orderingProfile=ordering_profile,
                totalEntryCount=len(ordered), leafCount=len(leaves), treeHeight=level, topDigest=children[0]['digest'])
    if not _fits(root): raise ValueError('manifest-root-size')
    ref = digest(root); blocks[ref] = root
    return dict(rootDigest=ref, root=root, blocks=blocks)


SEMANTIC_FIELDS = frozenset(('schema', 'contractProfile', 'adapterVersions', 'ontologyManifestRoot',
    'dependencyRoleRegistryRevision', 'knowledgeMode', 'cutoff', 'effectiveScope',
    'canonicalSelectionPredicate', 'product', 'purpose', 'historicalPolicyManifestRoot',
    'identityAdjudicationManifestRoot', 'recordManifestRoot', 'dependencyManifestRoot', 'coverageManifestRoot'))


def semantic_identity(value):
    if type(value) is not dict or set(value) != SEMANTIC_FIELDS or value['schema'] != 'wls.semantic-projection.v1':
        raise ValueError('semantic-projection-fields')
    return digest(value)

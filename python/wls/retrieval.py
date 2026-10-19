"""Eligible-snapshot retrieval reference. No writes, model calls or SQL authority.

Trusted host resolves records/current policy. Revocation epoch is checked before
returning any result; callers must repeat the check before each delivery/page.
"""
from collections import Counter
import math
import re
import unicodedata
import json
from pathlib import Path
from bisect import bisect_right
_PROFILE=json.loads((Path(__file__).resolve().parents[2]/'contracts/retrieval/unicode-profile.json').read_text())
_ASSIGNED=_PROFILE['assigned_ranges'];_ALNUM=_PROFILE['alnum_ranges']
def _contains(ranges,c):
    n=ord(c);i=bisect_right(ranges,[n,0x110000])-1
    return i>=0 and n<=ranges[i][1]
from .validate import instant
from .codec import digest

COMPUTATIONAL_ROLES = frozenset(('derived-from', 'extracted-from', 'execution-input', 'model-input'))
TOKENIZER = 'wls.nfkc-casefold-alnum.v1'


def tokens(text):
    if type(text) is not str or len(text.encode('utf-8')) > 262144: raise ValueError('lexical-text-budget')
    if any(not _contains(_ASSIGNED,c) for c in text):raise ValueError('unprofiled-codepoint')
    folded=''.join(_PROFILE['casefold'].get(str(ord(c)),c) for c in unicodedata.normalize('NFKC',text))
    words=[];word=[]
    for c in folded:
        if _contains(_ALNUM,c):word.append(c)
        elif word:words.append(''.join(word));word=[]
    if word:words.append(''.join(word))
    return words


def eligible_snapshot(records, roots, *, cutoff, access, current_epoch, expected_epoch,
                      role_registry, effective_at=None):
    """Resolve complete prerequisite closure without exposing excluded IDs/counts.

    access(record) is a trusted current ACL/rights/purpose predicate. Registry
    values specify world_valid_required; unknown roles or intervals fail closed.
    Domain relations belong to the graph, never this prerequisite DAG.
    """
    if current_epoch() != expected_epoch: raise ValueError('serving-fence')
    boundary = instant(cutoff)
    if boundary.tzinfo is None: raise ValueError('cutoff-timezone')
    at = instant(effective_at) if effective_at is not None else None
    if at is not None and at.tzinfo is None: raise ValueError('effective-timezone')
    if len(records) > 1_000_000 or len(roots) > 5000: raise ValueError('eligibility-budget')
    memo, visiting, selected = {}, set(), {}
    def visit(ref, require_world=False):
        key = (ref, require_world)
        if key in memo: return memo[key]
        if ref in visiting: raise ValueError('computational-cycle')
        if len(visiting) >= 128 or len(memo) >= 25000: raise ValueError('closure-budget')
        row = records.get(ref)
        if row is None: memo[key] = False; return False
        try:
            clocks = [instant(row[c]) for c in ('received_at', 'available_at', 'admitted_at')]
            if any(c.tzinfo is None for c in clocks) or not clocks[0] <= clocks[1] <= clocks[2] <= boundary or not access(row):
                memo[key] = False; return False
            if require_world and at is not None:
                interval = row['world_valid']
                start = instant(interval['start'])
                end = interval.get('end')
                if interval['end_kind'] not in ('known', 'open') or start.tzinfo is None or start > at:
                    memo[key] = False; return False
                if interval['end_kind'] == 'known' and (end is None or instant(end).tzinfo is None or at >= instant(end)):
                    memo[key] = False; return False
                if interval['end_kind'] == 'open' and end is not None: raise ValueError('interval-binding')
            visiting.add(ref)
            for dep in row['prerequisites']:
                role = dep['role']
                if role not in COMPUTATIONAL_ROLES or role not in role_registry:
                    memo[key] = False; return False
                if not visit(dep['ref'], bool(role_registry[role]['world_valid_required'])):
                    memo[key] = False; return False
            selected[ref] = row
            memo[key] = True
            return True
        except (KeyError, TypeError, ValueError, AttributeError) as error:
            if str(error) in ('computational-cycle', 'closure-budget'): raise
            memo[key] = False; return False
        finally: visiting.discard(ref)
    accepted = [ref for ref in sorted(set(roots)) if visit(ref, True)]
    # Failed roots must not contribute partially visited prerequisites.
    closure = set()
    def collect(ref):
        if ref in closure: return
        closure.add(ref)
        for dep in records[ref]['prerequisites']: collect(dep['ref'])
    for ref in accepted: collect(ref)
    if current_epoch() != expected_epoch: raise ValueError('serving-fence')
    return {ref: selected[ref] for ref in sorted(closure)}


def bm25(query, documents):
    if len(documents) > 25000: raise ValueError('lexical-corpus-budget')
    q = set(tokens(query)); counts = {ref: Counter(tokens(text)) for ref, text in documents.items()}
    lengths = {ref: sum(c.values()) for ref, c in counts.items()}
    average = sum(lengths.values()) / len(lengths) if lengths else 0
    frequencies = {t: sum(t in c for c in counts.values()) for t in q}
    result = []
    for ref, c in counts.items():
        score = 0.0
        for t in sorted(q):
            f = c[t]
            if f:
                inverse = math.log(1 + (len(counts) - frequencies[t] + .5) / (frequencies[t] + .5))
                score += inverse * f * 2.2 / (f + 1.2 * (.25 + .75 * lengths[ref] / average))
        if score > 0: result.append((ref, score))
    return sorted(result, key=lambda r: (-r[1], r[0].encode('utf-8')))[:200]


def cosine(query, vectors):
    if not query or len(query) > 4096 or len(vectors) > 25000: raise ValueError('semantic-budget')
    def valid(v):
        return len(v) == len(query) and all(type(x) in (int, float) and math.isfinite(x) for x in v) and abs(sum(x*x for x in v)-1) <= 1e-8
    if not valid(query) or any(not valid(v) for v in vectors.values()): raise ValueError('normalized-vector-required')
    return sorted(((ref, sum(a*b for a,b in zip(query,v))) for ref,v in vectors.items()), key=lambda r: (-r[1], r[0].encode('utf-8')))[:200]


def fuse(lexical, semantic, graph, *, exact_ids=()):
    scores = {}
    for ranking, weight in ((lexical, 1), (semantic, 1), (graph, .5)):
        seen = set()
        for rank, item in enumerate(ranking, 1):
            ref = item[0]
            if ref in seen: raise ValueError('duplicate-ranked-id')
            seen.add(ref); scores[ref] = scores.get(ref, 0) + weight / (60 + rank)
    exact = sorted(set(exact_ids), key=lambda r: r.encode('utf-8'))
    if len(exact) > 20: raise ValueError('exact-evidence-reserve-budget')
    ranking = sorted(scores, key=lambda ref: (-scores[ref], ref.encode('utf-8')))
    return {'exact_evidence': exact, 'rerank_candidates': exact + [r for r in ranking if r not in exact][:40-len(exact)],
            'generation_candidates': exact + [r for r in ranking if r not in exact][:20-len(exact)],
            'fusion_profile_ref': 'wls.rrf-60-1-1-0.5.v1'}


def access_attestation(semantic_ref, epoch, principal_ref, purpose, checked_at):
    return digest({'schema': 'wls.current-access-attestation.v1', 'semantic_ref': semantic_ref,
                   'epoch': epoch, 'principal_ref': principal_ref, 'purpose': purpose, 'checked_at': checked_at})

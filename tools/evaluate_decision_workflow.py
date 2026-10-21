"""Evaluate paired human observations; never infer judgments from system output.
Baseline: analyst reads the same frozen source versions using existing documents,
search and spreadsheet notes, without WLS. WLS uses the identical cutoff/corpus.
Input rows must be independently adjudicated; empty input reports missingness.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

BASELINE = 'manual-document-search-and-spreadsheet-v1'

def evaluate(document):
    if document.get('baseline') != BASELINE or document.get('mode') not in ('human-observations', 'synthetic-contract-test'):
        raise ValueError('baseline-and-mode-required')
    rows = document['cases']
    ids = set()
    seconds = []; tp = fp = fn = links = false_links = claims = cited = replay = 0
    for row in rows:
        if not row.get('id') or row['id'] in ids:
            raise ValueError('unique-case-required')
        ids.add(row['id'])
        for key in ('evaluator', 'corpusDigest', 'cutoff', 'adjudicationRef'):
            if not isinstance(row.get(key), str) or not row[key].strip():
                raise ValueError('independent-observation-binding-required:' + key)
        for key in ('baselineSeconds', 'wlsSeconds'):
            x = row[key]
            if type(x) not in (int, float) or not math.isfinite(x) or x < 0:
                raise ValueError('invalid-duration')
        seconds.append(row['baselineSeconds'] - row['wlsSeconds'])
        sets = {}
        for key in ('consequentialTruth', 'detectedChanges', 'assertedLinks', 'falseLinks', 'claims', 'supportedClaims'):
            values = row[key]
            if not isinstance(values, list) or any(not isinstance(v, str) or not v for v in values) or len(values) != len(set(values)):
                raise ValueError('unique-adjudicated-items-required')
            sets[key] = set(values)
        if not sets['falseLinks'] <= sets['assertedLinks'] or not sets['supportedClaims'] <= sets['claims']:
            raise ValueError('invalid-adjudicated-subset')
        tp += len(sets['detectedChanges'] & sets['consequentialTruth'])
        fp += len(sets['detectedChanges'] - sets['consequentialTruth'])
        fn += len(sets['consequentialTruth'] - sets['detectedChanges'])
        links += len(sets['assertedLinks']); false_links += len(sets['falseLinks'])
        claims += len(sets['claims']); cited += len(sets['supportedClaims'])
        for key in ('originalResultDigest', 'replayedResultDigest'):
            value = row[key]
            if not isinstance(value, str) or len(value) != 71 or not value.startswith('sha256:'):
                raise ValueError('result-digest-required')
            int(value[7:], 16)
        replay += row['originalResultDigest'] == row['replayedResultDigest']
    ratio = lambda n, d: {'numerator': n, 'denominator': d, 'value': n / d if d else None}
    return {'schema': 'wls.decision-evaluation.v1', 'baseline': BASELINE, 'mode': document['mode'],
            'inputDigest': 'sha256:' + hashlib.sha256(json.dumps(document, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest(),
            'cases': len(rows), 'meanPairedSecondsSaved': sum(seconds)/len(seconds) if seconds else None,
            'changePrecision': ratio(tp, tp+fp), 'changeRecall': ratio(tp, tp+fn),
            'falseEntityLinkRate': ratio(false_links, links), 'citationCoverage': ratio(cited, claims),
            'exactReplayRate': ratio(replay, len(rows)),
            'limitations': ['Evaluator identities and judgments are supplied observations, not authenticated by this program.',
                            'No demand, pricing or monetary savings inference. No acceptance threshold has been approved.',
                            'Synthetic contract tests do not measure analyst benefit.'],
            'missingInputs': [] if rows else ['Paired timed sessions on identical frozen evidence and cutoff',
                'Independent consequential-change and false-link adjudications', 'Claim/support inventory and retained replay digests']}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path); parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(evaluate(json.loads(args.input.read_text())), indent=2, allow_nan=False)+'\n')

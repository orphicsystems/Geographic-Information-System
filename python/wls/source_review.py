"""Evidence-bound review drafts. Neither a licence grant nor Ledger admission."""
import hashlib
import re
from .codec import digest
from .rights import ACTIONS
from .source_transport import ENDPOINTS
from .source_normalizers import normalize, support, _json

PROFILES = {'stb-service': ('stb-metadata',), 'seaway-notices': ('seaway-terms',),
            'statcan-series': ('statcan-metadata',)}


def review_packet(source_id, inputs):
    if source_id not in PROFILES or set(inputs) != {source_id, *PROFILES[source_id]}:
        raise ValueError('source-review-input-profile')
    references = []
    for key in [source_id, *PROFILES[source_id]]:
        capture, raw = inputs[key]
        if (type(raw) is not bytes or not 1 <= len(raw) <= 262144
                or capture.get('status') != 'captured' or capture.get('sourceId') != key
                or capture.get('url') != ENDPOINTS[key].url
                or capture.get('collector') != 'wls.fixed-managed-https.v1'
                or capture.get('response', {}).get('status') != 200
                or capture.get('response', {}).get('mediaType') != ENDPOINTS[key].media
                or capture.get('artifactDigest') != 'sha256:' + hashlib.sha256(raw).hexdigest()
                or capture.get('byteLength') != len(raw) or capture.get('canonicalAdmission') is not False):
            raise ValueError('source-review-capture-binding')
        from .validate import instant
        received, started = instant(capture['receivedAt']), instant(capture['requestStartedAt'])
        if received.tzinfo is None or started.tzinfo is None or received < started:
            raise ValueError('source-review-capture-clock')
        references.append({'sourceId': key, 'url': capture['url'],
                           'artifactDigest': capture['artifactDigest'], 'byteLength': len(raw),
                           'receivedAt': capture['receivedAt'], 'captureDigest': digest(capture)})
    rows = normalize(inputs[source_id][1], inputs[source_id][0])
    if source_id == 'stb-service':
        metadata = _json(inputs['stb-metadata'][1])
        if metadata.get('dataset_id') != 'ep724-public-data':
            raise ValueError('stb-review-dataset-binding')
        fields = metadata.get('metas', {}).get('default', {})
        if 'license' not in fields or 'license_url' not in fields:
            raise ValueError('stb-review-license-fields-missing')
        findings = [{'kind': 'portal-license-metadata', 'declaredLicense': fields['license'],
                     'declaredLicenseUrl': fields['license_url'],
                     'sourceRef': references[1]['artifactDigest'],
                     'locator': '/metas/default', 'scope': 'metadata-only-not-a-permission-verdict'}]
        limitations = [('The portal supplies no licence in the retained metadata.' if fields['license'] is None and fields['license_url'] is None else 'The declared portal licence still requires action-specific review.') + ' Public reporting status is not a six-action rights qualification.',
                       'Carrier methodologies, route/terminal maps and complete pagination remain unqualified.']
    elif source_id == 'statcan-series':
        from .statcan_review import coordinate_review
        findings = [coordinate_review(inputs[source_id][1], inputs['statcan-metadata'][1])]
        limitations = ['Source unit codes remain unmapped; no currency, scalar conversion or qualified unit is inferred.',
                       'The selected broad chemical/plastic/rubber member and source NAPCS footnotes are not a reviewed edition crosswalk or material grade.',
                       'All countries is an aggregate, not a partner breakdown or concentration denominator.',
                       'Province of import clearance is not necessarily province of consumption; retain the original footnote.',
                       'Offsetless source release text is not a publication instant. Metadata does not confer action-specific rights or admission.']
    else:
        raw = inputs['seaway-terms'][1]
        matches = list(re.finditer(rb'<h4>Ownership</h4>\s*(<p>.*?</p>)', raw, re.S))
        if len(matches) != 1:
            raise ValueError('seaway-review-ownership-anchor')
        match = matches[0]
        findings = [{'kind': 'site-ownership-terms', 'sourceRef': references[1]['artifactDigest'],
                     'locator': support(raw, match.start(1), match.end(1)),
                     'scope': 'unchanged-distribution-language; transformation-and-commercial-scope-not-adjudicated'}]
        limitations = ['The retained site terms discuss unchanged distribution and proprietary site content; derived product/action scopes still need an explicit rights determination.',
                       'Only index entries are normalized; notice bodies, regional coverage and effective restrictions remain unqualified.']
    gate = {'state': 'unknown', 'reviewedTermsRef': None, 'reviewer': None,
            'rightsVersion': None, 'reviewedAt': None, 'effectiveFrom': None, 'expiresAt': None}
    return {'schema': 'wls.source-review-draft.v1', 'sourceId': source_id,
            'status': 'evidence-prepared-not-adjudicated', 'canonicalAdmission': False,
            'inputs': references, 'normalizationDigest': digest({'schema': 'wls.normalized-candidates.v1', 'rows': rows}),
            'candidateCount': len(rows), 'findings': findings,
            'qualificationDraft': {'sourceId': source_id, 'allowedProducts': [], 'allowedPurposes': [],
                                   'gates': {action: dict(gate) for action in sorted(ACTIONS)}},
            'missingDecisions': ['Explicit per-action/product/purpose rights decision with retained terms references, reviewer and validity.',
                                 'Separate source ACL, owner capture review and Ledger admission.'],
            'limitations': limitations}

"""Offline packet assembly/verification; no canonical journal and no transmission."""
from copy import deepcopy
import hashlib
import json
from .codec import digest
from .rights import evaluate

DIMENSIONS={'integrity','attribution','time','semantics','plausibility','corroboration','decision'}

def findings(target, *, bytes_ok=None, publisher_attested=None, trusted_time=None):
    checks={'integrity':bytes_ok,'attribution':publisher_attested,'time':trusted_time}
    return [{'schema':'wls.scoped-finding.v1','targetRef':target,'dimension':d,
             'outcome': 'unknown' if checks.get(d) is None else ('pass' if checks[d] else 'fail'),
             'verifierId':'wls:offline-checker.v1','policyRef':'wls:scoped-checks.v1',
             'limitations':['Integrity is not source truth; collector identity is not publisher identity.']}
            for d in sorted(DIMENSIONS)]

def independent_sources(claims):
    groups={}
    for claim in claims:
        if not claim.get('upstreamDependencyGroup'):raise ValueError('dependency-group-required')
        groups.setdefault(claim['upstreamDependencyGroup'],[]).append(claim['id'])
    return {'underlyingSourceCount':len(groups),'groups':groups,
            'limitations':['Different dependency groups alone do not prove independent corroboration.']}

def build_packet(investigation, artifacts, profiles, *, product, at):
    entries=[];included={}
    for artifact in artifacts:
        if set(artifact)-{'id','bytes','rightsRef','mediaType'}:raise ValueError('artifact-fields')
        verdict=evaluate(profiles[artifact['rightsRef']],'redistribution',product,at)
        raw=artifact['bytes']
        if not isinstance(raw,bytes) or len(raw)>1048576:raise ValueError('artifact-byte-limit')
        sha='sha256:'+hashlib.sha256(raw).hexdigest()
        entry={'id':artifact['id'],'digest':sha,'sizeBytes':len(raw),'rightsRef':artifact['rightsRef'],
               'included':verdict['allowed'],'disposition':verdict['reason']}
        if verdict['allowed']:included[artifact['id']]=raw.hex()
        entries.append(entry)
    packet={'schema':'wls.evidence-packet.v1','investigation':deepcopy(investigation),
            'manifest':entries,'artifactsHex':included,'createdAt':at,
            'externalDelivery':False,'limitations':['A packet is an export view, not canonical admission or trusted time.']}
    packet['packetDigest']=digest(packet)
    return packet

def verify_packet(packet):
    if packet.get('schema')!='wls.evidence-packet.v1':raise ValueError('unsupported-packet-version')
    if packet.get('packetDigest')!=digest({k:v for k,v in packet.items() if k!='packetDigest'}):raise ValueError('packet-integrity')
    ids=set()
    for entry in packet['manifest']:
        if entry['id'] in ids:raise ValueError('duplicate-artifact')
        ids.add(entry['id'])
        if entry['included']:
            raw=bytes.fromhex(packet['artifactsHex'][entry['id']])
            if len(raw)!=entry['sizeBytes'] or 'sha256:'+hashlib.sha256(raw).hexdigest()!=entry['digest']:raise ValueError('artifact-integrity')
        elif entry['id'] in packet['artifactsHex']:raise ValueError('excluded-artifact-present')
    if set(packet['artifactsHex'])!={e['id'] for e in packet['manifest'] if e['included']}:raise ValueError('artifact-membership')
    return {'integrity':'pass','admission':'not-established','sourceTruth':'not-established','execution':'not-performed'}

def save_view(projection, *, product, selected_ids, filters, results):
    ids={row['id'] for row in projection['rows']}
    if not set(selected_ids)<=ids:raise ValueError('selection-not-in-projection')
    view={'schema':'wls.saved-investigation.v1','projection':deepcopy(projection),
          'product':product,'selectedIds':list(selected_ids),'filters':deepcopy(filters),'results':deepcopy(results)}
    view['viewDigest']=digest(view)
    return view

def reopen_view(saved):
    if saved.get('schema')!='wls.saved-investigation.v1' or saved.get('viewDigest')!=digest({k:v for k,v in saved.items() if k!='viewDigest'}):
        raise ValueError('saved-investigation-integrity')
    return deepcopy(saved)

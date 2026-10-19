"""Offline packet assembly/verification; no canonical journal and no transmission."""
from copy import deepcopy
import hashlib
import json
import re
from .validate import instant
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
    if not isinstance(packet,dict) or set(packet)!={'schema','investigation','manifest','artifactsHex','createdAt','externalDelivery','limitations','packetDigest'}:raise ValueError('packet-fields')
    if packet.get('schema')!='wls.evidence-packet.v1':raise ValueError('unsupported-packet-version')
    if packet['externalDelivery'] is not False or not isinstance(packet['manifest'],list) or not isinstance(packet['artifactsHex'],dict) or not isinstance(packet['limitations'],list) or any(not isinstance(x,str) for x in packet['limitations']):raise ValueError('packet-contract')
    if not isinstance(packet['createdAt'],str) or instant(packet['createdAt']).tzinfo is None:raise ValueError('packet-time')
    if packet.get('packetDigest')!=digest({k:v for k,v in packet.items() if k!='packetDigest'}):raise ValueError('packet-integrity')
    ids=set()
    for entry in packet['manifest']:
        if not isinstance(entry,dict) or set(entry)!={'id','digest','sizeBytes','rightsRef','included','disposition'}:raise ValueError('artifact-fields')
        if any(not isinstance(entry[k],str) or not entry[k] for k in ['id','rightsRef','disposition']) or type(entry['included']) is not bool or not isinstance(entry['digest'],str) or not re.fullmatch(r'sha256:[0-9a-f]{64}',entry['digest']):raise ValueError('artifact-contract')
        n=entry['sizeBytes']
        if isinstance(n,bool) or not isinstance(n,(int,float)) or int(n)!=n or not 0<=n<=1048576:raise ValueError('artifact-size')
        if entry['id'] in ids:raise ValueError('duplicate-artifact')
        ids.add(entry['id'])
        if entry['included']:
            text=packet['artifactsHex'].get(entry['id'])
            if not isinstance(text,str) or not re.fullmatch(r'(?:[0-9a-f]{2})*',text):raise ValueError('artifact-encoding')
            raw=bytes.fromhex(text)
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


def verify_recorded_packet(packet):
    """Independent offline read: validates bytes/closure, never imports an engine."""
    if packet.get('schema') != 'wls.recorded-evidence-packet.v1':
        raise ValueError('recorded-packet-schema')
    if packet.get('packetDigest') != digest({k:v for k,v in packet.items() if k!='packetDigest'}):
        raise ValueError('packet-integrity')
    if packet.get('externalDelivery') is not False or packet.get('physicalTruthAttested') is not False:
        raise ValueError('packet-authority-contract')
    entries=packet['manifest']
    if not isinstance(entries,list) or not 1<=len(entries)<=128:
        raise ValueError('packet-manifest-limit')
    ids=set();included=set()
    for e in entries:
        if not isinstance(e['id'],str) or e['id'] in ids or type(e['included']) is not bool:
            raise ValueError('packet-membership')
        ids.add(e['id'])
        n=e['sizeBytes']
        if isinstance(n,bool) or not isinstance(n,(int,float)) or int(n)!=n or not 0<=n<=1048576:
            raise ValueError('artifact-size')
        if e['included']:
            text=packet['artifactsHex'][e['id']]
            if not isinstance(text,str) or len(text)%2 or any(c not in '0123456789abcdef' for c in text):
                raise ValueError('artifact-encoding')
            raw=bytes.fromhex(text)
            if len(raw)!=n or 'sha256:'+hashlib.sha256(raw).hexdigest()!=e['digest']:
                raise ValueError('artifact-integrity')
            included.add(e['id'])
        elif e['id'] in packet['artifactsHex']:
            raise ValueError('excluded-artifact-present')
    if set(packet['artifactsHex'])!=included or not packet['targetRefs'] or not set(packet['targetRefs'])<=ids:
        raise ValueError('artifact-membership')
    lineage=packet['lineage'];records={r['id']:r for r in lineage['records']}
    if len(records)!=len(lineage['records']) or set(records)!=ids:
        raise ValueError('lineage-membership')
    graph={i:[] for i in ids}
    for edge in lineage['edges']:
        if edge['from'] not in ids or edge['to'] not in ids:
            raise ValueError('lineage-edge-membership')
        graph[edge['from']].append(edge['to'])
    for e in entries:
        if records[e['id']]['digest']!=e['digest']:
            raise ValueError('lineage-digest-binding')
    seen=set();visiting=set()
    def visit(i):
        if i in visiting:raise ValueError('lineage-cycle')
        if i in seen:return
        visiting.add(i)
        for ref in graph[i]:visit(ref)
        visiting.remove(i);seen.add(i)
    for i in graph:visit(i)
    return {'integrity':'pass','sourceTruth':'not-established','publisherAttestation':'not-established',
            'execution':'not-performed','externalDelivery':False,
            'includedArtifacts':len(included),'referenceOnlyArtifacts':len(ids)-len(included)}

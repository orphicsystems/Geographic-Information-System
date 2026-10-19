"""Source-specific candidates with exact support; no admission or identity promotion."""
from decimal import Decimal
import hashlib
import html
import json
import re
from .validate import instant

def sha(raw):return 'sha256:'+hashlib.sha256(raw).hexdigest()

def support(raw,start=0,end=None,*,pointer=None):
    end=len(raw) if end is None else end
    if not 0<=start<end<=len(raw):raise ValueError('invalid-byte-span')
    return {'artifactDigest':sha(raw),'byteStart':start,'byteEnd':end,
            'spanDigest':sha(raw[start:end]),'exactText':raw[start:end].decode('utf-8'),'jsonPointer':pointer}

def base(raw,capture,index,*,published_at=None,event_at=None):
    received=capture['receivedAt'];instant(received)
    if sha(raw)!=capture['artifactDigest']:raise ValueError('capture-integrity')
    if published_at:
        if instant(published_at)>instant(received):raise ValueError('source-publication-after-receipt')
    if event_at:instant(event_at)
    return {'id':'wls:candidate:'+sha(raw)[7:]+':'+str(index),'sourceId':capture['sourceId'],
            'sourceUrl':capture['url'],'publisherPublishedAt':published_at,'eventAt':event_at,
            'receivedAt':received,'availableAt':None,'admittedAt':None,'canonicalAdmission':False,
            'dependencies':[],'evidenceStatus':'source-reported-candidate'}

def cbsa(raw,capture):
    # Operate on bytes so support offsets are not character offsets.
    modified=re.search(rb'<meta\s+name="dcterms.modified"\s+content="([^"]+)"',raw)
    publication=modified[1].decode() if modified else None
    rows=[]
    for match in re.finditer(rb'<tr\b[^>]*>.*?</tr>',raw,re.S|re.I):
        block=match[0];cells=re.findall(rb'<t[dh]\b[^>]*>(.*?)</t[dh]>',block,re.S|re.I)
        clock=re.search(rb'<time\s+datetime="([^"]+)"',block)
        name=re.search(rb'<b>(.*?)</b>',cells[0],re.S) if cells else None
        if not name or len(cells)!=4 or not clock:continue
        clean=lambda b:html.unescape(re.sub('<[^>]+>',' ',b.decode('utf-8'))).strip()
        label=clean(name[1]);event=clock[1].decode()
        row=base(raw,capture,len(rows),published_at=publication,event_at=event)
        row.update(product='corridor',kind='border-wait-report',identity={'namespace':'cbsa:crossing-name','providerKey':label,'resolution':'candidate'},
                   crossing=label,commercialWait=clean(cells[2]),travellerWait=clean(cells[1]),
                   routeNodes=['windsor-border'] if label in ('Ambassador Bridge','Windsor-Detroit Tunnel','Gordie Howe International Bridge') else [],
                   direction='inbound-canada',modes=['truck'],effectiveFrom=event,effectiveTo=None,effectiveEndKind='unknown',
                   expiryPolicy='unknown; freshness must be assessed, no indefinite clear-route claim',
                   support=[support(raw,match.start(),match.end())],
                   summary=label+': commercial vehicles '+clean(cells[2]),
                   latitude=None,longitude=None,
                   limitations=['Reported border wait excludes approach-road delay.','A reported No Delay value is not route clearance or a measured zero.'])
        rows.append(row)
    if not rows:raise ValueError('cbsa-table-structure-unrecognized')
    return rows

def _json(raw):
    def pairs(items):
        result={}
        for k,v in items:
            if k in result:raise ValueError('duplicate-source-json-key')
            result[k]=v
        return result
    return json.loads(raw.decode('utf-8'),parse_float=Decimal,parse_int=Decimal,
                      parse_constant=lambda _:(_ for _ in ()).throw(ValueError('nonfinite-source-json')),object_pairs_hook=pairs)

def eccc_water(raw,capture):
    document=_json(raw)
    if document.get('type')!='FeatureCollection' or len(document['features'])>100:raise ValueError('eccc-collection-shape')
    rows=[]
    for i,feature in enumerate(document['features']):
        p=feature['properties'];point=feature.get('geometry');at=p['DATETIME'];instant(at)
        coords=point['coordinates'] if point and point['type']=='Point' else None
        if coords is not None and (len(coords)!=2 or not -180<=coords[0]<=180 or not -90<=coords[1]<=90):raise ValueError('coordinate-range')
        row=base(raw,capture,i,event_at=at)
        row.update(product='corridor',kind='hydrometric-observation',identity={'namespace':'eccc:station','providerKey':p['STATION_NUMBER'],'resolution':'provider-identified'},
                   station=p['STATION_NAME'],stationId=p['STATION_NUMBER'],
                   measurements={name:{'value':str(p[name]) if p.get(name) is not None else None,'unit':unit,'missing':p.get(name) is None,
                                       'qualitySymbol':p.get(name+'_SYMBOL_EN')} for name,unit in [('LEVEL','m'),('DISCHARGE','m3/s')]},
                   latitude=float(coords[1]) if coords else None,longitude=float(coords[0]) if coords else None,
                   horizontalCrs='OGC:CRS84',verticalDatum=None,routeNodes=[],direction='both',modes=['context'],
                   effectiveFrom=at,effectiveTo=None,effectiveEndKind='unknown',support=[support(raw,pointer='/features/'+str(i))],
                   summary=p['STATION_NAME']+': water level '+(str(p['LEVEL'])+' m' if p.get('LEVEL') is not None else 'unavailable'),
                   limitations=['Station context is not a truck restriction.','Publication clock and vertical datum are not supplied by this response.'])
        rows.append(row)
    return rows

def comtrade(raw,capture):
    document=_json(raw);rows=[]
    if len(document['data'])>100:raise ValueError('trade-row-limit')
    for i,p in enumerate(document['data']):
        if p['flowCode']!='M' or str(p['reporterCode'])!='124':raise ValueError('unreviewed-trade-scope')
        value=p.get('primaryValue')
        row=base(raw,capture,i)
        row.update(product='materials',kind='trade-aggregate',material='polypropylene-base-polymer',classification=p['classificationCode']+':'+p['cmdCode'],
                   period=p['period'],frequency=p['freqCode'],unit='USD',value=str(value) if value is not None else None,
                   region=None if p['partnerCode']==0 else 'comtrade:partner:'+str(p['partnerCode']),
                   partnerCode=str(p['partnerCode']),reporterCode=str(p['reporterCode']),suppressed=value is None,
                   aggregate=p.get('isAggregate'),reported=p.get('isReported'),
                   netWeight={'value':str(p['netWgt']) if p.get('netWgt') is not None else None,'unit':'kg','estimated':p.get('isNetWgtEstimated')},
                   support=[support(raw,pointer='/data/'+str(i))],latitude=None,longitude=None,
                   summary='Canada imports, '+p['classificationCode']+' '+p['cmdCode']+', '+p['period']+': '+str(value)+' USD',
                   limitations=['World total is not a regional breakdown or concentration denominator.','HS base polymer is not reinforced-compound grade or supplier capability.','Preview coverage and publisher publication time remain unqualified.'])
        rows.append(row)
    return rows

def gleif(raw,capture):
    document=_json(raw);rows=[]
    if len(document['data'])>100:raise ValueError('identity-row-limit')
    for i,p in enumerate(document['data']):
        a=p['attributes'];entity=a['entity'];registration=a['registration'];row=base(raw,capture,i)
        row.update(product='materials',kind='legal-entity-candidate',identity={'namespace':'gleif:lei','providerKey':a['lei'],'resolution':'provider-identified'},
                   legalName=entity['legalName']['name'],jurisdiction=entity.get('jurisdiction'),status=entity.get('status'),
                   registrationLastUpdate=registration.get('lastUpdateDate'),latitude=None,longitude=None,
                   support=[support(raw,pointer='/data/'+str(i))],summary=entity['legalName']['name']+' — LEI '+a['lei'],
                   limitations=['Legal identity is not a verified facility, production capability, supplier qualification or relationship to aggregate trade.'])
        rows.append(row)
    return rows

def ted(raw,capture):
    document=_json(raw);rows=[]
    if document.get('timedOut') is not False or len(document['notices'])>100:raise ValueError('incomplete-or-unbounded-ted-page')
    for i,p in enumerate(document['notices']):
        row=base(raw,capture,i)
        titles=p.get('notice-title',{})
        if not isinstance(titles,dict) or not all(isinstance(x,str) for x in titles.values()):raise ValueError('ted-language-map')
        row.update(product='procurement',kind='notice-search-metadata',providerId='ted',procedureId=p.get('procedure-identifier'),
                   noticeId=p['notice-identifier'],publicationNumber=p['publication-number'],
                   publicationDateOriginal=p.get('publication-date'),publisherPublishedAt=None,
                   lotId=None,capabilities=[],specification=None,deadline=None,status='unqualified-notice-metadata',supersedes=None,
                   noticeType=p.get('notice-type'),titlesByLanguage=titles,buyersByLanguage=p.get('buyer-name',{}),
                   support=[support(raw,pointer='/notices/'+str(i))],latitude=None,longitude=None,
                   summary='TED '+p['publication-number']+': notice metadata; lot, requirements and deadline require retained notice detail',
                   pagination={'totalNoticeCount':str(document.get('totalNoticeCount')),'returnedCount':len(document['notices']),'hasMore':bool(document.get('iterationNextToken')) or document.get('totalNoticeCount',0)>len(document['notices'])},
                   limitations=['Search metadata is not original-language notice or attachment qualification.','A date with a timezone offset but no time is not a precise publication instant.','No lot, amendment relationship, deadline or capability is inferred from translated titles.'])
        rows.append(row)
    return rows

def ted_notice(raw,capture):
    from xml.etree import ElementTree as ET
    if len(raw)>262144 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('xml-entities-or-byte-limit')
    root=ET.fromstring(raw)
    ns={'cbc':'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
        'cac':'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2'}
    def text(parent,path):
        node=parent.find(path,ns)
        return node.text.strip() if node is not None and node.text else None
    def date_time(date,time):
        if date is None or time is None:return None
        match=re.fullmatch(r'(\d{4}-\d{2}-\d{2})(Z|[+-]\d{2}:\d{2})?',date)
        zone=re.search(r'(Z|[+-]\d{2}:\d{2})$',time)
        if not match or not zone:return None
        if match[2] and match[2]!=zone[1]:raise ValueError('notice-clock-offset-conflict')
        value=match[1]+'T'+time;instant(value);return value
    if text(root,'cbc:CustomizationID')!='eforms-sdk-1.13':raise ValueError('unqualified-eforms-schema-version')
    notice=text(root,'cbc:ID');procedure=text(root,'cbc:ContractFolderID');version=text(root,'cbc:VersionID')
    if not notice or not procedure or not version:raise ValueError('notice-procedure-version-required')
    kind=text(root,'cbc:NoticeTypeCode');language=text(root,'cbc:NoticeLanguageCode')
    issued=date_time(text(root,'cbc:IssueDate'),text(root,'cbc:IssueTime'))
    lots=root.findall('cac:ProcurementProjectLot',ns)
    if not 1<=len(lots)<=100:raise ValueError('notice-lot-budget')
    rows=[]
    for i,lot in enumerate(lots):
        lot_id=text(lot,'cbc:ID')
        if not lot_id:raise ValueError('notice-lot-identity-required')
        descriptions=[{'language':d.attrib.get('languageID'),'text':d.text or ''} for d in lot.findall('cac:ProcurementProject/cbc:Description',ns)]
        codes=sorted({d.text for d in lot.findall('cac:ProcurementProject//cbc:ItemClassificationCode',ns) if d.attrib.get('listName')=='cpv' and d.text})
        deadline_parent=lot.find('cac:TenderingProcess/cac:TenderSubmissionDeadlinePeriod',ns)
        deadline=date_time(text(deadline_parent,'cbc:EndDate'),text(deadline_parent,'cbc:EndTime')) if deadline_parent is not None else None
        row=base(raw,capture,i,event_at=issued)
        row.update(product='procurement',kind='original-language-eforms-lot',providerId='ted',procedureId=procedure,lotId=lot_id,
                   noticeId=notice,noticeVersion=version,noticeType=kind,originalLanguage=language,issuedAt=issued,
                   capabilities=['polymers'] if '19520000' in codes else [],capabilityMapRef='wls:cpv-screening.v1',classificationCodes=codes,
                   specification='\n'.join(d['text'] for d in descriptions) if descriptions else None,descriptions=descriptions,deadline=deadline,
                   status='awarded' if kind=='can-standard' else 'unqualified-notice-status',supersedes=None,
                   latitude=None,longitude=None,support=[support(raw,pointer='UBL:ProcurementProjectLot/'+lot_id)],
                   summary='TED '+notice+' / '+lot_id+': '+(descriptions[0]['text'] if descriptions else 'description unavailable'),
                   limitations=['Document issuance is not TED publication time.','Unsigned downloaded XML does not independently authenticate an official signed notice.','CPV screening is a category match, not buyer acceptance or supplier qualification.','Revision links require an explicit retained relationship decision.'])
        rows.append(row)
    return rows

NORMALIZERS={'cbsa-waits':cbsa,'eccc-water':eccc_water,'comtrade-preview':comtrade,'gleif-identity':gleif,'ted-search':ted,'ted-notice':ted_notice}
def normalize(raw,capture):
    try:normalizer=NORMALIZERS[capture['sourceId']]
    except KeyError:raise ValueError('source-normalizer-unqualified')
    return normalizer(raw,capture)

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
    from .material_profiles import GRADE_OR_STOCK, profile_for_source
    document=_json(raw);rows=[]
    if len(document['data'])>100:raise ValueError('trade-row-limit')
    loaded,profile=profile_for_source(capture['sourceId'])
    for i,p in enumerate(document['data']):
        if p['flowCode']!=profile['flowCode'] or str(p['reporterCode'])!=profile['reporterCode']:raise ValueError('unreviewed-trade-scope')
        try:codes=profile['editions'][p['classificationCode']]['codes']
        except KeyError:raise ValueError('unreviewed-trade-scope') from None
        found=[item for item in codes if item['cmdCode']==str(p['cmdCode'])]
        if len(found)!=1:raise ValueError('unreviewed-trade-scope')
        member=found[0]
        if not profile['preserveHistoricalRow']:
            if p['freqCode']!=profile['frequencyCode']:raise ValueError('unreviewed-trade-scope')
            period=str(p['period'])
            if not re.fullmatch(profile['periodPattern'], period):raise ValueError('unreviewed-trade-period')
            if str(p['partnerCode']) not in profile['partners']['admittedCodes']:raise ValueError('unreviewed-trade-partner')
        value=p.get('primaryValue')
        row=base(raw,capture,i)
        if profile['preserveHistoricalRow']:
            row.update(product='materials',kind='trade-aggregate',material=member['materialId'],classification=p['classificationCode']+':'+p['cmdCode'],
                       period=p['period'],frequency=p['freqCode'],unit='USD',value=str(value) if value is not None else None,
                       region=None if p['partnerCode']==0 else 'comtrade:partner:'+str(p['partnerCode']),
                       partnerCode=str(p['partnerCode']),reporterCode=str(p['reporterCode']),suppressed=value is None,
                       aggregate=p.get('isAggregate'),reported=p.get('isReported'),
                       netWeight={'value':str(p['netWgt']) if p.get('netWgt') is not None else None,'unit':'kg','estimated':p.get('isNetWgtEstimated')},
                       support=[support(raw,pointer='/data/'+str(i))],latitude=None,longitude=None,
                       summary='Canada imports, '+p['classificationCode']+' '+p['cmdCode']+', '+p['period']+': '+str(value)+' USD',
                       limitations=['World total is not a regional breakdown or concentration denominator.','HS base polymer is not reinforced-compound grade or supplier capability.','Preview coverage and publisher publication time remain unqualified.'])
        else:
            row.update(product='materials',kind='trade-aggregate',productProfileId=profile['id'],productProfileVersion=loaded['profileVersion'],
                       material=member['materialId'],materialRole=member['role'],gradeClaim=False,supplierStockClaim=False,
                       classification=p['classificationCode']+':'+str(p['cmdCode']),
                       period=str(p['period']),frequency=p['freqCode'],unit='USD',value=str(value) if value is not None else None,
                       region=None,partnerCode=str(p['partnerCode']),reporterCode=str(p['reporterCode']),suppressed=value is None,
                       aggregate=p.get('isAggregate'),reported=p.get('isReported'),
                       netWeight={'value':str(p['netWgt']) if p.get('netWgt') is not None else None,'unit':'kg','estimated':p.get('isNetWgtEstimated')},
                       support=[support(raw,pointer='/data/'+str(i))],latitude=None,longitude=None,
                       summary='Canada imports, '+p['classificationCode']+' '+str(p['cmdCode'])+', '+str(p['period'])+': '+str(value)+' USD. '+GRADE_OR_STOCK,
                       limitations=[GRADE_OR_STOCK,'World total is not a regional breakdown or concentration denominator.','Heading membership is not a concordance across HS editions. Cross-edition concordance is UNVERIFIED.','Preview coverage and publisher publication time remain unqualified.'])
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
        'cac':'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
        'ext':'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2',
        'efext':'http://data.europa.eu/p27/eforms-ubl-extensions/1',
        'efac':'http://data.europa.eu/p27/eforms-ubl-extension-aggregate-components/1',
        'efbc':'http://data.europa.eu/p27/eforms-ubl-extension-basic-components/1'}
    def text(parent,path):
        nodes=parent.findall(path,ns)
        if len(nodes)>1:raise ValueError('notice-ambiguous-scalar')
        node=nodes[0] if nodes else None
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
    # TED eForms 1.13 BT-758 is a publisher-declared notice/version reference.
    # It is retained verbatim, not promoted to a canonical row predecessor.
    changes=root.findall('ext:UBLExtensions/ext:UBLExtension/ext:ExtensionContent/efext:EformsExtension/efac:Changes',ns)
    if len(changes)>1 or len(changes)!=len(root.findall('.//efac:Changes',ns)):raise ValueError('notice-ambiguous-changes')
    change=changes[0] if changes else None
    previous=text(change,'efbc:ChangedNoticeIdentifier') if change is not None else None
    reason=text(change,'efac:ChangeReason/cbc:ReasonCode') if change is not None else None
    if change is not None and (not previous or not reason):raise ValueError('notice-change-reference-and-reason-required')
    descriptions_of_change=[]
    if change is not None:
        for entry in change.findall('efac:Change',ns):
            sections=[n.text.strip() for n in entry.findall('efac:ChangedSection/efbc:ChangedSectionIdentifier',ns) if n.text]
            indicator=text(entry,'efbc:ProcurementDocumentsChangeIndicator');date=text(entry,'efbc:ProcurementDocumentsChangeDate')
            if indicator not in (None,'true','false') or (indicator=='true')!=(date is not None):raise ValueError('notice-documents-change-policy')
            descriptions_of_change.append({'sections':sections,'descriptions':[{'language':n.attrib.get('languageID'),'text':n.text or ''} for n in entry.findall('efbc:ChangeDescription',ns)],'procurementDocumentsChanged':None if indicator is None else indicator=='true','procurementDocumentsChangeDateOriginal':date})
    lots=root.findall('cac:ProcurementProjectLot',ns)
    if not 1<=len(lots)<=100:raise ValueError('notice-lot-budget')
    rows=[];seen_lots=set()
    for i,lot in enumerate(lots):
        lot_id=text(lot,'cbc:ID')
        if not lot_id or lot_id in seen_lots:raise ValueError('notice-lot-identity-required')
        seen_lots.add(lot_id)
        descriptions=[{'language':d.attrib.get('languageID'),'text':d.text or ''} for d in lot.findall('cac:ProcurementProject/cbc:Description',ns)]
        codes=sorted({d.text for d in lot.findall('cac:ProcurementProject//cbc:ItemClassificationCode',ns) if d.attrib.get('listName')=='cpv' and d.text})
        deadline_parent=lot.find('cac:TenderingProcess/cac:TenderSubmissionDeadlinePeriod',ns)
        deadline=date_time(text(deadline_parent,'cbc:EndDate'),text(deadline_parent,'cbc:EndTime')) if deadline_parent is not None else None
        row=base(raw,capture,i,event_at=issued)
        row.update(product='procurement',kind='original-language-eforms-lot',providerId='ted',procedureId=procedure,lotId=lot_id,
                   noticeId=notice,noticeVersion=version,noticeType=kind,originalLanguage=language,issuedAt=issued,
                   capabilities=['polymers'] if '19520000' in codes else [],capabilityMapRef='wls:cpv-screening.v1',classificationCodes=codes,
                   specification='\n'.join(d['text'] for d in descriptions) if descriptions else None,descriptions=descriptions,deadline=deadline,
                   status='cancelled' if previous and reason=='cancel' else 'cancellation-intent' if previous and reason=='cancel-intent' else 'awarded' if kind=='can-standard' else ('amended' if previous else 'open') if kind=='cn-standard' and root.tag=='{urn:oasis:names:specification:ubl:schema:xsd:ContractNotice-2}ContractNotice' else 'unqualified-notice-status',supersedes=None,
                   changedNoticeIdentifier=previous,changeReasonCode=reason,declaredChanges=descriptions_of_change,
                   latitude=None,longitude=None,support=[support(raw,pointer='UBL:ProcurementProjectLot/'+lot_id)],
                   summary='TED '+notice+' / '+lot_id+': '+(descriptions[0]['text'] if descriptions else 'description unavailable'),
                   limitations=['Document issuance is not TED publication time.','Unsigned downloaded XML does not independently authenticate an official signed notice.','CPV screening is a category match, not buyer acceptance or supplier qualification.','Revision links require an explicit retained relationship decision.'])
        rows.append(row)
    return rows

NORMALIZERS={'cbsa-waits':cbsa,'eccc-water':eccc_water,'comtrade-preview':comtrade,'comtrade-polyethylene':comtrade,'gleif-identity':gleif,'ted-search':ted,'ted-notice':ted_notice}
def normalize(raw,capture):
    try:normalizer=NORMALIZERS[capture['sourceId']]
    except KeyError:raise ValueError('source-normalizer-unqualified')
    return normalizer(raw,capture)


def eccc_weather(raw,capture):
    document=_json(raw)
    if document.get('type')!='FeatureCollection' or len(document['features'])>100:raise ValueError('eccc-weather-shape')
    rows=[]
    for i,feature in enumerate(document['features']):
        p=feature['properties'];at=p['date_tm-value'];instant(at)
        point=feature.get('geometry');coords=point['coordinates'] if point and point['type']=='Point' else None
        if coords is not None and (len(coords) not in (2,3) or not -180<=coords[0]<=180 or not -90<=coords[1]<=90):raise ValueError('weather-coordinate')
        row=base(raw,capture,i,event_at=at)
        fields=('air_temp','rel_hum','avg_wnd_spd_10m_pst1mt','avg_wnd_dir_10m_pst1mt','rnfl_amt_pst1mt','snw_dpth')
        row.update(product='corridor',kind='surface-weather-observation',identity={'namespace':'eccc:msc-station','providerKey':str(p['msc_id-value']),'resolution':'provider-identified'},
            station=p['stn_nam-value'],sourceProcessedAt=p.get('processed_date_tm'),forecast=False,
            measurements={name:{'value':str(p[name]) if p.get(name) is not None else None,'unit':p.get(name+'-uom'),
                               'missing':p.get(name) is None,'sourceQualityCode':str(p[name+'-qa']) if p.get(name+'-qa') is not None else None} for name in fields},
            latitude=float(coords[1]) if coords else None,longitude=float(coords[0]) if coords else None,
            sourceThirdOrdinate=str(coords[2]) if coords and len(coords)==3 else None,verticalDatum=None,horizontalCrs='OGC:CRS84',
            routeNodes=[],direction='both',modes=['context'],effectiveFrom=at,effectiveTo=None,effectiveEndKind='unknown',
            summary=p['stn_nam-value']+': observed air temperature '+(str(p['air_temp'])+' '+p['air_temp-uom'] if p.get('air_temp') is not None else 'unavailable'),
            support=[support(raw,pointer='/features/'+str(i))],limitations=['Returned observations may be old; receipt is not observation time.','Quality codes are source flags, not calibrated uncertainty.','Station weather is not a route restriction or a forecast.','Vertical datum is unknown; third ordinate is retained without a height claim.'])
        rows.append(row)
    return rows


def ontario511_events(raw,capture):
    from datetime import datetime,timezone
    document=_json(raw)
    if type(document) is not list or len(document)>100:raise ValueError('ontario511-event-budget')
    def clock(v):
        if v is None:return None
        if type(v) not in (int,Decimal) or v!=int(v) or not 0<=v<=4102444800:raise ValueError('ontario511-unix-clock')
        return datetime.fromtimestamp(int(v),timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')
    rows=[];seen=set()
    for i,p in enumerate(document):
        if type(p['ID']) not in (int,Decimal) or p['ID']!=int(p['ID']) or p['ID']<0 or p['ID'] in seen:raise ValueError('ontario511-event-id')
        seen.add(p['ID']);direction=p['DirectionOfTravel']
        if direction not in ('Unknown','All Directions','Northbound','Eastbound','Southbound','Westbound','Inbound','Outbound','Both Directions'):raise ValueError('ontario511-direction')
        x,y=p.get('Longitude'),p.get('Latitude')
        if (x is None)!=(y is None) or x is not None and (type(x) not in (int,Decimal) or type(y) not in (int,Decimal) or not -180<=x<=180 or not -90<=y<=90):raise ValueError('ontario511-coordinate')
        reported,updated,start,end=map(clock,[p.get(k) for k in ('Reported','LastUpdated','StartDate','PlannedEndDate')])
        if start and end and instant(end)<=instant(start):raise ValueError('ontario511-planned-interval')
        if type(p['IsFullClosure']) is not bool:raise ValueError('ontario511-closure-flag')
        restrictions=p.get('Restrictions')
        if restrictions is not None and (type(restrictions) is not dict or set(restrictions)-{'Width','Height','Length','Weight','Speed'}):raise ValueError('ontario511-restrictions')
        units={'Width':'ft','Height':'ft','Length':None,'Weight':'source:Tons-unspecified','Speed':'mph'}
        row=base(raw,capture,i,event_at=reported)
        row.update(product='corridor',kind='reported-road-event',identity={'namespace':'ontario511:event','providerKey':str(p['ID']),'resolution':'provider-identified'},
            roadway=p['RoadwayName'],sourceOrganization=p.get('Organization'),sourceEventId=p.get('SourceId'),sourceDirection=direction,
            direction=direction.lower(),routeNodes=[],modes=['truck','car'],effectiveFrom=start,effectiveTo=None,effectiveEndKind='unknown',
            plannedEndAt=end,sourceUpdatedAt=updated,reportedFullClosure=p['IsFullClosure'],recurrence=p.get('Recurrence'),recurrenceSchedules=p.get('RecurrenceSchedules'),
            restrictions={k:{'value':str(v) if v is not None else None,'unit':units[k]} for k,v in (restrictions or {}).items()},
            longitude=float(x) if x is not None else None,latitude=float(y) if y is not None else None,horizontalCrs='OGC:CRS84',verticalDatum=None,
            summary=p['Description'],support=[support(raw,pointer='/'+str(i))],limitations=['Planned end is not an observed end.','Roadway and compass direction require a retained route mapping before route applicability.','Recurrence is retained but not expanded; restriction weight ton basis and length units require qualification.'])
        rows.append(row)
    return rows


NORMALIZERS.update({'eccc-weather':eccc_weather,'ontario511-events':ontario511_events})


def statcan_series(raw,capture):
    document=_json(raw);rows=[]
    if type(document) is not list or len(document)>10:raise ValueError('statcan-series-budget')
    for series_index,result in enumerate(document):
        p=result.get('object',{})
        if result['status']!='SUCCESS' or p.get('responseStatusCode')!=0:raise ValueError('statcan-series-unavailable')
        if str(p['productId'])!='12100175' or p['coordinate']!='7.1.6.1.0.0.0.0.0.0' or len(p['vectorDataPoint'])>100:raise ValueError('statcan-unreviewed-coordinate')
        for j,point in enumerate(p['vectorDataPoint']):
            value=point.get('value');row=base(raw,capture,len(rows))
            row.update(product='materials',kind='trade-aggregate',material='unmapped-chemical-plastic-rubber-aggregate',classification='NAPCS:edition-unqualified:aggregate6',
                period=point['refPerRaw'],frequencyCode=str(point['frequencyCode']),unit='unqualified-source-unit',unitQualified=False,
                value=str(value) if value is not None else None,region=None,sourceGeography='Ontario',sourcePartner='All countries',
                tableId=str(p['productId']),coordinate=p['coordinate'],vectorId=str(p['vectorId']),scalarFactorCode=str(point['scalarFactorCode']),decimals=str(point['decimals']),
                sourceSymbolCode=str(point['symbolCode']),sourceStatusCode=str(point['statusCode']),securityLevelCode=str(point['securityLevelCode']),
                suppressed=value is None or point['securityLevelCode']!=0,sourceReleaseRepresentation=point['releaseTime'],
                summary='StatCan '+str(p['vectorId'])+' '+point['refPerRaw']+': '+(str(value) if value is not None else 'unavailable')+' (source scalar/unit require qualification)',
                support=[support(raw,pointer='/'+str(series_index)+'/object/vectorDataPoint/'+str(j))],
                analysisEligibility='blocked-unqualified-unit-classification-and-partner-breakdown',
                limitations=['Broad chemical/plastic/rubber aggregate is not polypropylene, not polyethylene, and not a resin grade or supplier stock.','Release time has no offset in the response; it is not converted into a publication instant.','Scalar code and decimal precision are retained separately, not applied without a qualified unit profile.','All-country total cannot be a partner concentration denominator.'])
            rows.append(row)
    return rows


NORMALIZERS.update({'statcan-series':statcan_series})

from .rail_sources import stb_service
NORMALIZERS.update({'stb-service':stb_service})

from .ted_documents import ted_notice_documents
NORMALIZERS.update({'ted-notice-documents':ted_notice_documents})

from .seaway_sources import seaway_notices
NORMALIZERS.update({'seaway-notices':seaway_notices})

from .facility_sources import echo_facilities
NORMALIZERS.update({'echo-facilities':echo_facilities})

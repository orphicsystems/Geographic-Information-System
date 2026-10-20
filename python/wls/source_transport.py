"""Fixed-source HTTPS transport via the environment's managed proxy.

Separate from the direct, public-address-pinned collector. Proxy DNS and routing
are explicitly trusted here; TLS hostname validation is still mandatory. No URL,
headers, credentials, redirect target or proxy setting comes from a UI request.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import socket
import ssl
import time
import threading
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPSHandler, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

@dataclass(frozen=True)
class Endpoint:
    url: str
    product: str
    media: str
    body: bytes|None=None

ENDPOINTS={
    'echo-facilities':Endpoint('https://echodata.epa.gov/echo/echo_rest_services.get_facility_info?output=JSON&p_fn=BASF&p_st=MI','materials','application/json'),
    'echo-terms':Endpoint('https://www.epa.gov/web-policies-and-procedures/epa-disclaimers','terms','text/html'),
    'echo-documentation':Endpoint('https://echo.epa.gov/tools/web-services','documentation','text/html'),
    'stb-service':Endpoint('https://opendata.stb.gov/api/explore/v2.1/catalog/datasets/ep724-public-data/records?where=railroad_mark%3D%22CN%22&order_by=report_period_end_date%20DESC&limit=3','corridor','application/json'),
    'stb-metadata':Endpoint('https://opendata.stb.gov/api/explore/v2.1/catalog/datasets/ep724-public-data','documentation','application/json'),
    'seaway-notices':Endpoint('https://greatlakes-seaway.com/en/news-and-information/notices/seaway-notices/','corridor','text/html'),
    'seaway-terms':Endpoint('https://greatlakes-seaway.com/en/privacy-policy/','terms','text/html'),
    'seaway-notice-2026-4':Endpoint('https://greatlakes-seaway.com/wp-content/uploads/2026/03/notice20260323_en.pdf','corridor','application/pdf'),
    'seaway-notice-2026-5':Endpoint('https://greatlakes-seaway.com/wp-content/uploads/2026/04/notice20260402a_en.pdf','corridor','application/pdf'),
    'seaway-notice-2026-6':Endpoint('https://greatlakes-seaway.com/wp-content/uploads/2026/04/notice20260402b_en.pdf','corridor','application/pdf'),
    'ontario511-event-doc':Endpoint('https://511on.ca/help/endpoint/event','documentation','text/html'),
    'canadabuys-new':Endpoint('https://canadabuys.canada.ca/opendata/pub/newTenderNotice-nouvelAvisAppelOffres.csv','procurement','text/csv'),
    'canadabuys-dictionary':Endpoint('https://donnees-data.tpsgc-pwgsc.gc.ca/ba2/ac-cb/achatscanada-canadabuys-dd.xml','documentation','application/xml'),
    'statcan-series':Endpoint('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods','materials','application/json',b'[{"productId":12100175,"coordinate":"7.1.6.1.0.0.0.0.0.0","latestN":2}]'),
    'statcan-metadata':Endpoint('https://www150.statcan.gc.ca/t1/wds/rest/getCubeMetadata','materials','application/json',b'[{"productId":12100175}]'),

    'ted-notice':Endpoint('https://ted.europa.eu/en/notice/674256-2026/xml','procurement','application/xml'),
    'ted-notice-documents':Endpoint('https://ted.europa.eu/en/notice/674256-2026/xml','procurement','application/xml'),
    'ted-search':Endpoint('https://api.ted.europa.eu/v3/notices/search','procurement','application/json',b'{"query":"publication-date >= 20261001 AND (classification-cpv = 19520000 OR classification-cpv = 24950000)","fields":["publication-number","publication-date","notice-title","notice-type","buyer-name","procedure-identifier","notice-identifier"],"page":1,"limit":3,"scope":"ALL"}'),
    'cbsa-waits':Endpoint('https://www.cbsa-asfc.gc.ca/bwt-taf/menu-eng.html','corridor','text/html'),
    'cbsa-terms':Endpoint('https://www.cbsa-asfc.gc.ca/help-aide/in-ai-eng.html','terms','text/html'),
    'eccc-water':Endpoint('https://api.weather.gc.ca/collections/hydrometric-realtime/items?f=json&limit=3&bbox=-83.2,42,-79.5,43.9&datetime=2026-10-18T00:00:00Z/..','corridor','application/json'),
    'eccc-weather':Endpoint('https://api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=3&bbox=-83.2,42,-79.5,43.9','corridor','application/json'),
    'eccc-terms':Endpoint('https://eccc-msc.github.io/open-data/licence/readme_en/','terms','text/html'),
    'gleif-identity':Endpoint('https://api.gleif.org/api/v1/lei-records?page[size]=3&filter[entity.legalName]=BASF','materials','application/vnd.api+json'),
    'gleif-terms':Endpoint('https://www.gleif.org/en/meta/lei-data-terms-of-use/','terms','text/html'),
    'statcan-trade':Endpoint('https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1210017501','materials','text/html'),
    'statcan-terms':Endpoint('https://www.statcan.gc.ca/en/terms-conditions/open-licence','terms','text/html'),
    'comtrade-preview':Endpoint('https://comtradeapi.un.org/public/v1/preview/C/A/HS?period=2024&reporterCode=124&cmdCode=390210&flowCode=M&partnerCode=0&partner2Code=0&customsCode=C00&motCode=0&maxRecords=100','materials','application/json'),
    'comtrade-terms':Endpoint('https://uncomtrade.org/docs/policy-on-comtrade-data-use/','terms','text/html'),
    'comtrade-redistribution':Endpoint('https://uncomtrade.org/docs/re-dissemination-of-data/','terms','text/html'),
    'ted-terms':Endpoint('https://ted.europa.eu/en/legal-notice','terms','text/html'),
}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def capture(source_id, *, max_bytes=1048576, timeout=15, opener=None):
    if source_id not in ENDPOINTS:raise ValueError('unregistered-source')
    if not 1<=max_bytes<=1048576 or not 0<timeout<=15:raise ValueError('capture-limits')
    endpoint=ENDPOINTS[source_id]
    now=lambda:datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    started=now();deadline=time.monotonic()+timeout
    manifest={'schema':'wls.source-capture.v1','sourceId':source_id,'url':endpoint.url,
              'collector':'wls.fixed-managed-https.v1','transportTrust':'environment-managed-proxy-routing-and-dns; verified-target-tls',
              'requestStartedAt':started,'receivedAt':None,'publishedAt':None,'status':'failed',
              'request':{'method':'POST' if endpoint.body else 'GET','bodyDigest':('sha256:'+hashlib.sha256(endpoint.body).hexdigest()) if endpoint.body else None,'redirects':'refused','maximumBytes':max_bytes,'timeoutSeconds':timeout},
              'canonicalAdmission':False}
    response=None
    try:
        request=Request(endpoint.url,data=endpoint.body,headers={'User-Agent':'WorldLogisticsSystems/0.1 private qualification','Accept-Encoding':'identity','Accept':endpoint.media,**({'Content-Type':'application/json'} if endpoint.body else {})})
        response=(opener or build_opener(NoRedirect,HTTPSHandler(context=ssl.create_default_context()))).open(request,timeout=timeout)
        if response.status!=200:raise ValueError('non-document-response:'+str(response.status))
        if response.geturl()!=endpoint.url:raise ValueError('unexpected-response-url')
        if response.headers.get('Content-Encoding','identity').lower()!='identity':raise ValueError('encoded-response-refused')
        media=response.headers.get('Content-Type','').split(';')[0].lower()
        if media!=endpoint.media:raise ValueError('unexpected-media-type:'+media)
        data=bytearray()
        while True:
            remaining=deadline-time.monotonic()
            if remaining<=0:raise TimeoutError('total-capture-deadline')
            # read1 makes at most one underlying read. Recompute the socket's
            # deadline per chunk so a slowly streaming peer cannot reset it.
            if hasattr(response,'fp') and hasattr(response.fp,'raw'):
                response.fp.raw._sock.settimeout(remaining)
            chunk=response.read1(min(65536,max_bytes+1-len(data)))
            if not chunk:break
            data.extend(chunk)
            if len(data)>max_bytes:raise ValueError('capture-byte-limit')
        if time.monotonic()>deadline:raise TimeoutError('total-capture-deadline')
        if not data:raise ValueError('empty-document')
        if media not in ('application/pdf','application/zip'):
            bytes(data).decode('utf-8',errors='strict')
        manifest.update(status='captured',receivedAt=now(),byteLength=len(data),artifactDigest='sha256:'+hashlib.sha256(data).hexdigest(),
                        response={'status':200,'mediaType':media,'etag':response.headers.get('ETag'),'lastModified':response.headers.get('Last-Modified')})
        return manifest,bytes(data)
    except HTTPError as error:
        manifest.update(status='source-unavailable',httpStatus=error.code,diagnostic='http-status:'+str(error.code))
        retry_after=error.headers.get('Retry-After','') if error.headers else ''
        # Only bounded delta-seconds; never retain an untrusted header verbatim.
        if retry_after.isascii() and retry_after.isdecimal() and len(retry_after)<=4:
            manifest['retryAfterSeconds']=min(int(retry_after),3600)
        error.close()
    except (URLError,TimeoutError,socket.timeout,ValueError,OSError) as error:
        # URL/proxy credentials and raw exception strings never enter receipts.
        code=str(error).split(':',1)[0] if isinstance(error,ValueError) else type(error).__name__
        diagnostic=code if code in {'non-document-response','unexpected-response-url','encoded-response-refused',
            'unexpected-media-type','capture-byte-limit','empty-document','TimeoutError','URLError','OSError'} else type(error).__name__
        manifest.update(diagnostic=diagnostic)
    finally:
        if response:response.close()
    manifest['finishedAt']=now()
    return manifest,None


class OriginBudget:
    """Process-local scheduling for the fixed source registry, not a journal.

    Production distributed scheduling must supply its own shared limiter. This
    instance serializes starts per origin and bounds wait/cancellation locally.
    """
    def __init__(self, interval=1.0, clock=time.monotonic):
        if not 0 < interval <= 60:raise ValueError('source-rate-interval')
        self.interval,self.clock,self.next_start,self.lock=interval,clock,{},threading.Lock()

    def reserve(self, source_id):
        if source_id not in ENDPOINTS:raise ValueError('unregistered-source')
        origin=urlsplit(ENDPOINTS[source_id].url).netloc
        with self.lock:
            now=self.clock();at=max(now,self.next_start.get(origin,now))
            self.next_start[origin]=at+self.interval
            return max(0,at-now)


ORIGIN_BUDGET=OriginBudget()


def capture_with_retry(source_id, *, max_bytes=1048576, attempts=3, total_seconds=30,
                       cancelled=None, limiter=ORIGIN_BUDGET, clock=time.monotonic,
                       wait=None, transport=capture):
    """Bounded owner collector policy; each HTTP attempt retains its own receipt.

    No redirect following, response-supplied URLs, automatic credential changes,
    or silent success after cancellation. Retry-After beyond budget refuses.
    """
    if (source_id not in ENDPOINTS or type(attempts) is not int or not 1<=attempts<=3
            or not 0<total_seconds<=45 or not 1<=max_bytes<=1048576):
        raise ValueError('source-retry-policy')
    cancelled=cancelled or threading.Event()
    wait=wait or cancelled.wait
    start=clock();receipts=[];delay=0;raw=None;status='failed'
    for index in range(attempts):
        if cancelled.is_set():status='cancelled';break
        delay=max(delay,limiter.reserve(source_id))
        if clock()-start+delay>=total_seconds:status='rate-budget-exhausted';break
        if delay and wait(delay) or cancelled.is_set():status='cancelled';break
        remaining=total_seconds-(clock()-start)
        if remaining<=0:status='time-budget-exhausted';break
        receipt,body=transport(source_id,max_bytes=max_bytes,timeout=min(15,remaining))
        receipts.append(receipt)
        if cancelled.is_set():status='cancelled';break
        if clock()-start>total_seconds:status='time-budget-exhausted';break
        if body is not None and receipt.get('status')=='captured':raw=body;status='captured';break
        # Parsing, media, origin, byte and permission failures are never retried.
        transient=receipt.get('httpStatus') in (429,502,503,504) or receipt.get('diagnostic') in ('TimeoutError','URLError')
        if not transient:status=receipt.get('status','failed');break
        delay=max(2**index,receipt.get('retryAfterSeconds',0))
        status='retry-budget-exhausted'
    return {'schema':'wls.source-capture-series.v1','sourceId':source_id,'status':status,
        'attempts':receipts,'maximumAttempts':attempts,'totalBudgetSeconds':total_seconds,
        'elapsedSeconds':clock()-start,'canonicalAdmission':False,
        'rateScope':'process-local-origin-starts; not a distributed production limiter'},raw

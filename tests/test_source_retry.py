"""Fixed collector backoff/cancellation contracts; no network traffic."""
from pathlib import Path
import sys
import threading
from urllib.error import HTTPError
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
from wls.source_transport import capture, capture_with_retry, OriginBudget


class Clock:
    def __init__(self):self.now=0;self.waits=[]
    def __call__(self):return self.now
    def wait(self,delay):self.waits.append(delay);self.now+=delay;return False


def collect(sequence, **kwargs):
    clock=Clock(); calls=[]
    def transport(source,**limits):
        calls.append((source,limits));return sequence.pop(0)
    result,body=capture_with_retry('echo-terms',clock=clock,wait=clock.wait,
        limiter=OriginBudget(clock=clock),transport=transport,**kwargs)
    return result,body,calls,clock


def test_transient_failures_keep_each_receipt_and_honor_retry_after():
    result,body,calls,clock=collect([
        ({'status':'source-unavailable','httpStatus':429,'retryAfterSeconds':3},None),
        ({'status':'source-unavailable','httpStatus':503},None),
        ({'status':'captured','artifactDigest':'fixture:digest'},b'original')])
    assert result['status']=='captured' and body==b'original'
    assert len(result['attempts'])==len(calls)==3 and clock.waits==[3,2]
    assert all(call[1]['timeout']<=15 for call in calls)


@pytest.mark.parametrize('receipt',[{'status':'source-unavailable','httpStatus':403},
    {'status':'source-unavailable','httpStatus':404},{'status':'failed','diagnostic':'capture-byte-limit'},
    {'status':'failed','diagnostic':'unexpected-response-url'},{'status':'failed','diagnostic':'unexpected-media-type'}])
def test_nontransient_or_policy_failures_are_not_retried(receipt):
    result,body,calls,_=collect([(receipt,None)])
    assert body is None and len(calls)==1 and result['status']==receipt['status']


def test_retry_after_never_exceeds_total_budget_or_silently_ignores_server_limit():
    result,body,calls,clock=collect([({'status':'source-unavailable','httpStatus':429,'retryAfterSeconds':3600},None)])
    assert result['status']=='rate-budget-exhausted' and len(calls)==1 and not clock.waits and body is None
    result,body,calls,_=collect([({'status':'source-unavailable','httpStatus':503},None)]*3)
    assert result['status']=='retry-budget-exhausted' and len(calls)==3


def test_cancellation_during_fetch_or_wait_never_delivers_late_body():
    event=threading.Event();clock=Clock();calls=[]
    def transport(*a,**kw):
        calls.append(1);event.set();return {'status':'captured'},b'late'
    result,body=capture_with_retry('echo-terms',cancelled=event,clock=clock,
        limiter=OriginBudget(clock=clock),transport=transport,wait=clock.wait)
    assert result['status']=='cancelled' and len(result['attempts'])==1 and body is None
    event.clear()
    def unavailable(*a,**kw):return {'status':'source-unavailable','httpStatus':429},None
    def wait(delay):event.set();return True
    result,body=capture_with_retry('echo-terms',cancelled=event,clock=clock,
        limiter=OriginBudget(clock=clock),transport=unavailable,wait=wait)
    assert result['status']=='cancelled' and len(result['attempts'])==1


def test_rate_limit_is_shared_per_origin_but_not_across_unrelated_hosts():
    clock=Clock();limiter=OriginBudget(clock=clock)
    assert limiter.reserve('seaway-notices')==0
    assert limiter.reserve('seaway-terms')==1
    assert limiter.reserve('echo-terms')==0


def test_http_headers_and_opener_exception_secrets_are_not_retained():
    class Opener:
        def open(self,*a,**kw):raise HTTPError('https://secret.invalid/?token=secret',429,'secret',{'Retry-After':'9999'},None)
    receipt,body=capture('echo-terms',opener=Opener())
    assert receipt['retryAfterSeconds']==3600 and body is None and 'secret' not in str(receipt)
    class Malformed:
        def open(self,*a,**kw):raise ValueError('secret-proxy-password')
    receipt,body=capture('echo-terms',opener=Malformed())
    assert receipt['diagnostic']=='ValueError' and 'secret' not in str(receipt)


def test_unregistered_urls_and_invalid_budgets_refuse():
    for kwargs in [{'attempts':4},{'total_seconds':46},{'max_bytes':1048577}]:
        with pytest.raises(ValueError):capture_with_retry('echo-terms',**kwargs)
    with pytest.raises(ValueError):capture_with_retry('https://127.0.0.1/secret')

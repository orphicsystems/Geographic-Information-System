import sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.fetch import validate_url,public_addresses,FetchRefusal
@pytest.mark.parametrize('url',['http://example.org/','https://user:secret@example.org/','https://example.org/?token=secret','https://example.org/#x','file:///tmp/x','https://127.0.0.1/','https://example.org:444/'])
def test_untrusted_url_never_reaches_socket(url):
    with pytest.raises((ValueError,FetchRefusal)):validate_url(url,{'https://example.org/'})
@pytest.mark.parametrize('ip',['127.0.0.1','10.0.0.1','169.254.169.254','::1','fe80::1','224.0.0.1','::ffff:127.0.0.1'])
def test_dns_private_rebinding_refuses(ip):
    with pytest.raises(FetchRefusal):public_addresses('example.org',lambda *a,**kw:[(2,1,6,'',(ip,443))])
def test_source_is_exact_allowlist():
    assert validate_url('https://example.org/allowed',{'https://example.org/allowed'}).path=='/allowed'

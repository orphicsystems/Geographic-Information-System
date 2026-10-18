"""Bounded HTTPS GET, exact origin/path allowlist, address-pinned TLS, no redirects."""
import http.client
import ipaddress
import socket
import ssl
import time
from urllib.parse import urlsplit

class FetchRefusal(ValueError):pass

def validate_url(url, allowed):
    p=urlsplit(url)
    if p.scheme!='https' or p.username or p.password or p.fragment or p.port not in (None,443):
        raise FetchRefusal('unsafe-source-url')
    if url not in allowed or not p.hostname or p.query:
        raise FetchRefusal('source-selector-not-allowlisted')
    return p

def public_addresses(host, resolver=socket.getaddrinfo):
    addresses=resolver(host,443,type=socket.SOCK_STREAM)
    if not addresses:raise FetchRefusal('dns-empty')
    for entry in addresses:
        ip=ipaddress.ip_address(entry[4][0])
        if not ip.is_global or ip.is_multicast or ip.is_unspecified:
            raise FetchRefusal('nonpublic-source-address')
    return addresses

class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self,host,addresses,timeout):
        super().__init__(host,timeout=timeout,context=ssl.create_default_context())
        self.addresses=addresses
    def connect(self):
        # Do not resolve again after public-address validation.
        family,kind,proto,_,address=self.addresses[0]
        sock=socket.socket(family,kind,proto);sock.settimeout(self.timeout)
        try:
            sock.connect(address)
            self.sock=self._context.wrap_socket(sock,server_hostname=self.host)
        except BaseException:sock.close();raise

def fetch(url, allowed, *, max_bytes=1048576, timeout=8, cancelled=None):
    if not 1<=max_bytes<=1048576 or not 0<timeout<=15:raise FetchRefusal('resource-policy')
    p=validate_url(url,allowed)
    if cancelled is not None and cancelled.is_set():raise FetchRefusal('cancelled')
    addresses=public_addresses(p.hostname)
    connection=PinnedHTTPS(p.hostname,addresses,timeout)
    started=time.monotonic()
    try:
        connection.request('GET',p.path or '/',headers={'User-Agent':'WorldLogisticsSystems/0.1 private research','Accept-Encoding':'identity','Connection':'close'})
        response=connection.getresponse()
        if response.status==429:raise FetchRefusal('rate-limited:no-automatic-retry')
        if 300<=response.status<400:raise FetchRefusal('redirect-not-qualified')
        if response.status!=200:raise FetchRefusal('http-status:'+str(response.status))
        if response.getheader('Content-Encoding','identity').lower()!='identity':raise FetchRefusal('compressed-response-unqualified')
        length=response.getheader('Content-Length')
        if length and (not length.isdecimal() or int(length)>max_bytes):raise FetchRefusal('body-limit')
        chunks=[];size=0
        while True:
            if cancelled is not None and cancelled.is_set():raise FetchRefusal('cancelled')
            if time.monotonic()-started>timeout:raise FetchRefusal('fetch-deadline')
            chunk=response.read(min(16384,max_bytes-size+1))
            if not chunk:break
            size+=len(chunk)
            if size>max_bytes:raise FetchRefusal('body-limit')
            chunks.append(chunk)
        return b''.join(chunks),{'status':response.status,'contentType':response.getheader('Content-Type'),
                                'etag':response.getheader('ETag'),'lastModified':response.getheader('Last-Modified'),
                                'elapsedSeconds':time.monotonic()-started,'redirects':0}
    finally:connection.close()

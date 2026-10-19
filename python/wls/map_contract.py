"""Map protocol preparation; no browser, credential, IPC listener or renderer is activated."""
from .measurement import keys,text as _text,finite,instant
def text(value):
 _text(value)
 if len(value)>256:raise ValueError('map-text-limit')

def event(e):
 keys(e,('schema','requestId','session','generation','capability','origin','action','payload'))
 if e['schema']!='wls.map-event.v1' or e['capability']!='view' or e['origin'] not in ('native','web','restore'):raise ValueError('map-version-or-capability')
 text(e['requestId']);text(e['session'])
 g=e['generation']
 if type(g) not in (int,float) or not 0<=g<=9007199254740991 or int(g)!=g:raise ValueError('map-generation')
 p=e['payload']
 if e['action']=='select':
  keys(p,('domainId','projectionId'));text(p['projectionId'])
  if p['domainId'] is not None:text(p['domainId'])
 elif e['action']=='set-cutoff':
  keys(p,('cutoff','mode'));instant(p['cutoff'])
  t=p['cutoff']
  if len(t)!=20 or not t.endswith('Z') or p['mode']!='system-available-as-of':raise ValueError('unsupported-time-mode')
 elif e['action']=='camera':
  keys(p,('longitude','latitude','zoom'))
  for value in p.values():finite(value)
  if not -180<=p['longitude']<=180 or not -90<=p['latitude']<=90 or not 0<=p['zoom']<=22:raise ValueError('camera-bounds')
 else:raise ValueError('map-action-not-registered')
 return e

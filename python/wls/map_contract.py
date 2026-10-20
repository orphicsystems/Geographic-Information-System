"""Map protocol preparation; no browser, credential, IPC listener or renderer is activated."""
import re
from .measurement import keys,text as _text,finite,instant
def text(value):
 _text(value)
 if len(value)>256:raise ValueError('map-text-limit')

def event(e):
 keys(e,('schema','requestId','session','generation','capability','origin','action','payload'))
 if e['schema'] not in ('wls.map-event.v1','wls.map-layer-event.v1','wls.map-time-event.v1') or e['capability']!='view' or e['origin'] not in ('native','web','restore'):raise ValueError('map-version-or-capability')
 if (e['schema']=='wls.map-layer-event.v1')!=(e['action']=='layer-presentation'):raise ValueError('map-profile-action')
 if e['schema']=='wls.map-time-event.v1' and e['action']!='set-cutoff':raise ValueError('map-profile-action')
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
  pattern=r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'+(r'(?:\.[0-9]{3})?' if e['schema']=='wls.map-time-event.v1' else '')+'Z'
  if not re.fullmatch(pattern,t) or p['mode']!='system-available-as-of':raise ValueError('unsupported-time-mode')
 elif e['action']=='camera':
  keys(p,('longitude','latitude','zoom'))
  for value in p.values():finite(value)
  if not -180<=p['longitude']<=180 or not -90<=p['latitude']<=90 or not 0<=p['zoom']<=22:raise ValueError('camera-bounds')
 elif e['action']=='layer-presentation':
  keys(p,('projectionId','layers'));text(p['projectionId'])
  rows=p['layers']
  if type(rows) is not list or len(rows)!=2:raise ValueError('layer-presentation-budget')
  ids=set();orders=set()
  for row in rows:
   keys(row,('id','visible','opacity','order'));finite(row['opacity'])
   if (row['id'] not in ('records','previous') or row['id'] in ids or type(row['visible']) is not bool
       or not 0<=row['opacity']<=1 or type(row['order']) not in (int,float) or row['order'] not in (0,1)
       or row['order'] in orders):raise ValueError('layer-presentation-fields')
   ids.add(row['id']);orders.add(row['order'])
 else:raise ValueError('map-action-not-registered')
 return e

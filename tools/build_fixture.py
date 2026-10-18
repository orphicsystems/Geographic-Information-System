"""Create author-owned synthetic inputs, never simulated genuine captures."""
import hashlib
import json
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'python'))
from wls.validate import validate
from wls.codec import digest, loads

def stamp(hour, minute=0): return f'2026-10-18T{hour:02d}:{minute:02d}:00Z'
def clock(t): return {'value':t,'original':t,'precision':'second' if t else 'unknown','uncertaintySeconds':None,'basis':'synthetic authored fixture' if t else 'not supplied'}
artifacts={}
def row(id, product, title, text, received, usable, lat, lon, status, details, effective=None):
    artifact='fixture-artifact:'+id
    h='sha256:'+hashlib.sha256(text.encode()).hexdigest()
    artifacts[artifact]={'id':artifact,'text':text,'digest':h,'dataMode':'synthetic-main','rightsRef':'fixture-rights:internal-v1','internalDisplay':True}
    clocks={k:clock(None) for k in ['event','publication','received','usable','effectiveStart','effectiveEnd','correctionLearned','trustedTimestamp']}
    clocks.update(publication=clock(received),received=clock(received),usable=clock(usable),effectiveStart=clock(effective))
    assertion={'schemaId':'wls.Assertion.v1','schemaVersion':'1.0.0','id':'fixture-assertion:'+id,'entityId':'fixture-entity:'+id,'kind':product,
      'value':text,'unit':None,'eventStatus':'planned' if product=='procurement' or status=='planned' else 'unknown','clocks':clocks,'availableAt':usable,
      'support':[{'artifactRef':artifact,'digest':h,'locator':'UTF-8 entire fixture text','exactText':text}],
      'extractionMethod':'author-created test fixture; no source extraction','uncertainty':'No real-world claim','rightsRef':'fixture-rights:internal-v1'}
    validate(assertion)
    return {'id':'fixture-row:'+id,'product':product,'title':title,'summary':text,'status':status,'availableAt':usable,'effectiveAt':effective,
       'latitude':lat,'longitude':lon,'assertion':assertion,'details':[{'name':k,'value':v} for k,v in details.items()]}

rows=[
 row('border-inbound','corridor','Windsor • inbound Canada','SYNTHETIC: inbound-Canada wait is unavailable. Do not infer normal traffic.',stamp(12,4),stamp(13,10),42.31,-83.04,'unavailable',{'Direction':'Into Canada','Source candidate':'CBSA; not collected','Route':'Detroit to Windsor to Brampton'}),
 row('401-restriction','corridor','Highway 401 • restriction scenario','SYNTHETIC: hypothetical eastbound restriction, effective 14:00–16:00 UTC; not a real notice.',stamp(12),stamp(12,5),42.95,-81.22,'planned',{'Direction':'Eastbound','Mode':'Road','Source candidate':'Ontario 511; access unqualified'},stamp(14)),
 row('weather','corridor','Great Lakes • weather gap','SYNTHETIC: weather context missing; no forecast or observation is supplied.',stamp(12),stamp(12,1),43.1,-80.5,'gap',{'Source candidate':'ECCC GeoMet; not collected','Rail / Seaway':'Context only for this road charter'}),
 row('pp-us','materials','Polypropylene • example region A','SYNTHETIC: 60 kg of a 100 kg example denominator attributed to region A; no trade observation.',stamp(12),stamp(12,5),42.33,-83.05,'candidate',{'Material':'Polypropylene family','Amount':'60 kg','Denominator':'100 kg, synthetic period','HS mapping':'Unresolved; edition and compound composition require review'}),
 row('pp-ca','materials','Polypropylene • example region B','SYNTHETIC: 30 kg attributed to region B; remaining 10 kg unmapped. No supplier inventory claim.',stamp(12),stamp(12,5),43.73,-79.76,'candidate',{'Amount':'30 kg','Unmapped':'10 kg','Facility relationship':'Unqualified candidate only'}),
 row('proc-v1','procurement','Example procedure / lot 1 • original','SYNTHETIC ORIGINAL: polypropylene component; tensile test report required; deadline 2026-11-02T17:00:00-05:00.',stamp(12),stamp(12,5),43.73,-79.76,'superseded-after-15:10Z',{'Procedure':'fixture-procedure:polymer-001','Lot':'fixture-lot:1','Version':'1','Relevance':'Hypothetical capability fit, not win probability'}),
 row('proc-v2','procurement','Example procedure / lot 1 • amendment','SYNTHETIC AMENDMENT: glass-reinforced polypropylene; tensile and impact reports required; deadline 2026-11-05T17:00:00-05:00.',stamp(15),stamp(15,10),43.73,-79.76,'amended',{'Procedure':'fixture-procedure:polymer-001','Lot':'fixture-lot:1','Version':'2','Previous':'fixture-row:proc-v1','Changed requirement':'Glass reinforcement and impact report added','Deadline change':'2 November to 5 November; -05:00 offset retained'}),
]
# Original remains original; status changes are query-derived from available versions.
rows[5]['status']='original'
rows[1]['assertion']['clocks']['effectiveEnd']=clock(stamp(16))
projection={'schemaId':'wls.ProjectionEnvelope.v1','schemaVersion':'1.0.0','id':'fixture-projection:001','releaseRef':'fixture-release:001',
 'providerId':'wls.fixture-reader.v1','operationId':'wls.fixture-query.v1','executionId':'fixture-execution:authored-001',
 'inputRefs':list(artifacts),'nativePayloadIdentity':None,'parameters':[],'availableAt':stamp(17),'cutoff':stamp(17),'queryMode':'system-available-as-of',
 'coordinates':{'horizontalCrs':'EPSG:4326','verticalDatum':None,'axisOrder':'longitude,latitude','units':'degree','transformRef':None,'errorBound':None,'actualResolution':None},
 'rightsRef':'fixture-rights:internal-v1','resourcePolicy':{'maxInputBytes':1048576,'timeoutMs':2000,'maxOutputBytes':1048576,'device':'cpu'},
 'outputRefs':[r['id'] for r in rows],'limitations':['Synthetic fixture; no source capture, Ledger admission or NCP execution.','Coordinates are schematic. No route-clearance or supplier qualification.'],
 'dataMode':'synthetic-main','canonicalAdmission':False,'admissionRef':None,'completeness':'partial','rows':rows,
 'coverageWarnings':['Ontario 511 / CBSA / ECCC not connected.','Trade, entity and procurement sources not connected.','Industrial .industrial-data captures absent.'],'nextCursor':None}
validate(projection)
bundle={'projection':projection,'artifacts':artifacts}
(ROOT/'fixtures/synthetic/investigations.json').write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')

valid=[('unicode','{"é":"é","😀":"polymer","quote":"\\\"\\\\\\n"}'),('large-integer-string','{"integer":"9007199254740993"}'),('binary64','[0,-0,0.1,1.7976931348623157e-308]'),('null','{"value":null}'),('omitted','{}'),('matrix','{"variables":["x","y"],"covariance":[[2,1],[1,3]]}'),('timestamp','{"time":"2026-10-18T08:04:00-04:00"}'),('rational','{"numerator":"-3","denominator":"7"}')]
invalid=[('duplicate','{"x":1,"x":2}'),('nested-duplicate','{"a":{"x":1,"x":2}}'),('unsafe-integer','9007199254740993'),('overflow','1e999'),('underflow','1e-999'),('nan','NaN'),('surrogate','"\\ud800"'),('trailing','{}x'),('leading-zero','01'),('trailing-comma','[1,]')]
vectors=[{'id':id,'json':s,'accept':True,'digest':digest(loads(s))} for id,s in valid]+[{'id':id,'json':s,'accept':False} for id,s in invalid]
(ROOT/'contracts/golden-vectors/serialization.json').write_text(json.dumps(vectors,indent=2)+'\n')
print(f'Created {len(rows)} synthetic rows, {len(artifacts)} byte-bound fixture artifacts and {len(vectors)} codec vectors.')

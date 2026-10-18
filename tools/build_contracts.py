"""Generate the explicit v1 schemas. Review generated schemas as public contracts."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEXT = {'type': 'string', 'minLength': 1, 'maxLength': 4096}
ID = {'type': 'string', 'pattern': '^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,255}$'}
TIME = {'type': 'string', 'format': 'date-time', 'pattern': r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$'}
DIGEST = {'type':'string','pattern':'^sha256:[0-9a-f]{64}$'}
def enum(*values): return {'enum': list(values)}
def array(items, minimum=0): return {'type':'array','items':items,'minItems':minimum,'maxItems':1000}
def obj(props, optional=()): return {'type':'object','properties':props,'required':[k for k in props if k not in optional], 'additionalProperties':False}
def nullable(t): return {'anyOf':[t,{'type':'null'}]}

CLOCK = obj({'value':nullable(TIME),'original':nullable(TEXT),'precision':enum('second','millisecond','microsecond','unknown'),
 'uncertaintySeconds':nullable({'type':'number','minimum':0}), 'basis':TEXT})
CLOCKS = obj({k:CLOCK for k in ['event','publication','received','usable','effectiveStart','effectiveEnd','correctionLearned','trustedTimestamp']})
COORD = obj({'horizontalCrs':TEXT,'verticalDatum':nullable(TEXT),'axisOrder':enum('longitude,latitude','x,y'),
 'units':TEXT,'transformRef':nullable(ID),'errorBound':nullable({'type':'number','minimum':0}),'actualResolution':nullable(TEXT)})
SUPPORT = obj({'artifactRef':ID,'digest':DIGEST,'locator':TEXT,'exactText':nullable(TEXT)})
REFS = array(ID)
RESOURCE = obj({'maxInputBytes':{'type':'integer','minimum':1,'maximum':1048576},'timeoutMs':{'type':'integer','minimum':1,'maximum':60000},'maxOutputBytes':{'type':'integer','minimum':1,'maximum':1048576},'device':enum('cpu','disabled')})
FAMILIES = {
 'SourceProfile':obj({'id':ID,'providerId':ID,'family':TEXT,'url':{'type':'string','format':'uri'},'collectionMethod':TEXT,'coverage':TEXT,'cadence':TEXT,'rightsRef':ID,'upstreamDependencies':REFS,'language':TEXT,'missingnessRules':array(TEXT)}),
 'CaptureManifest':obj({'id':ID,'artifactRef':ID,'digest':DIGEST,'sourceVersion':ID,'selectors':array(TEXT),'responseMetadata':array(TEXT),'collectorId':ID,'clocks':CLOCKS,'outcome':enum('success','partial','failed','cancelled'),'rightsRef':ID,'gaps':array(TEXT)}),
 'Assertion':obj({'id':ID,'entityId':ID,'kind':TEXT,'value':nullable({'type':['string','number','boolean']}),'unit':nullable(TEXT),'eventStatus':enum('planned','estimated','actual','unknown'),'clocks':CLOCKS,'availableAt':nullable(TIME),'support':array(SUPPORT,1),'extractionMethod':TEXT,'uncertainty':nullable(TEXT),'rightsRef':ID}),
 'EntityRelationship':obj({'id':ID,'fromId':ID,'toId':ID,'relationshipType':TEXT,'status':enum('candidate','adjudicated','refused'),'alternatives':REFS,'rationale':TEXT,'clocks':CLOCKS,'availableAt':TIME,'support':array(SUPPORT,1)}),
 'AnalysisExecution':obj({'id':ID,'operationId':ID,'providerId':ID,'inputRefs':REFS,'cutoff':TIME,'parameterDigest':DIGEST,'codeRef':ID,'modelRef':nullable(ID),'configurationRef':ID,'startedAt':TIME,'endedAt':nullable(TIME),'availableAt':nullable(TIME),'status':enum('success','partial','failed','cancelled','held','refused'),'assumptions':array(TEXT),'outputRefs':REFS,'determinism':enum('deterministic','stochastic','unknown'),'resourcePolicy':RESOURCE}),
 'VerificationFinding':obj({'id':ID,'targetRef':ID,'checkId':ID,'policyRef':ID,'verifierId':ID,'evidenceRefs':REFS,'outcome':enum('pass','fail','unknown','not-applicable'),'dimension':enum('integrity','attribution','time','semantics','plausibility','corroboration','decision'),'uncertainty':nullable(TEXT),'limitations':array(TEXT)}),
 'Correction':obj({'id':ID,'previousRef':ID,'replacementRef':nullable(ID),'kind':enum('supersedes','corrects','withdraws'),'learnedAt':TIME,'availableAt':TIME,'support':array(SUPPORT,1)}),
 'DecisionContext':obj({'id':ID,'product':enum('materials','corridor','procurement'),'materialRef':nullable(ID),'routeRef':nullable(ID),'objective':TEXT,'constraints':array(TEXT),'assumptionStatus':enum('hypothetical','customer-confirmed'),'supportRefs':REFS}),
}
COMMON = {'providerId':ID,'operationId':ID,'executionId':ID,'inputRefs':REFS,'nativePayloadIdentity':nullable(obj({'schemaId':ID,'digest':DIGEST,'algorithm':TEXT})),
 'parameters':array(obj({'name':TEXT,'value':TEXT})),'availableAt':TIME,'cutoff':TIME,'queryMode':enum('current-retained','system-available-as-of','valid-at-system-as-of'),
 'coordinates':nullable(COORD),'rightsRef':ID,'resourcePolicy':RESOURCE,'outputRefs':REFS,'limitations':array(TEXT)}
FAMILIES['ExecutionEnvelope']=obj({**COMMON,'id':ID,'status':enum('success','partial','failed','cancelled','held','refused'),'payload':{'type':'object'}})
ROW=obj({'id':ID,'product':enum('materials','corridor','procurement'),'title':TEXT,'summary':TEXT,'status':TEXT,'availableAt':TIME,'effectiveAt':nullable(TIME),'latitude':{'type':'number','minimum':-90,'maximum':90},'longitude':{'type':'number','minimum':-180,'maximum':180},'assertion':FAMILIES['Assertion'],'details':array(obj({'name':TEXT,'value':TEXT}))})
FAMILIES['ProjectionEnvelope']=obj({**COMMON,'id':ID,'releaseRef':ID,'dataMode':enum('synthetic-main','synthetic-scene','recorded','internal-industrial'), 'canonicalAdmission':{'type':'boolean'},'admissionRef':nullable(ID),'completeness':enum('complete','partial','unavailable'),'rows':array(ROW),'coverageWarnings':array(TEXT),'nextCursor':nullable(TEXT)})
FAMILIES['ErrorEnvelope']=obj({'id':ID,'code':enum('malformed','unsupported','unavailable','rights-blocked','unauthorized','stale','cancelled','not-found','limit-exceeded'),'message':TEXT,'retryable':{'type':'boolean'}})

if __name__=='__main__':
 for name, schema in FAMILIES.items():
  schema['properties']={'schemaId':{'const':'wls.'+name+'.v1'},'schemaVersion':{'const':'1.0.0'},**schema['properties']}
  schema['required']=['schemaId','schemaVersion']+schema['required']
  schema.update({'$schema':'https://json-schema.org/draft/2020-12/schema','$id':'urn:wls:'+name+':1'})
  (ROOT/'contracts/json-schema'/f'{name}.json').write_text(json.dumps(schema,indent=2)+'\n')

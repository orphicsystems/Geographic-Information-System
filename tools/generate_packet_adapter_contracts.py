"""Generate the closed, negotiated retrieval packet sidecar profiles."""
import json
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'contracts/json-schema'
def obj(p):return {'type':'object','properties':p,'required':list(p),'additionalProperties':False}
def text(n=256):return {'type':'string','minLength':1,'maxLength':n}
def arr(items,n=128):return {'type':'array','items':items,'maxItems':n}
def enum(*values):return {'enum':list(values)}
ref=obj({'id':text(),'revision':text()});digest={'type':'string','pattern':'^sha256:[0-9a-f]{64}$'}
locator=obj({'kind':enum('source-span','artifact-bytes'),'artifactDigest':digest,'byteStart':{'type':'integer','minimum':0,'maximum':1048576},'byteEnd':{'type':'integer','minimum':0,'maximum':1048576},'spanDigest':digest})
anchor=obj({'normalized_record':{'anyOf':[ref,{'type':'null'}]},'row_ref':{'anyOf':[text(),{'type':'null'}]},'source_record':ref,'locator':locator})
entry=obj({'native_evidence_ref':text(),'retrieval_record':ref,'source_anchors':arr(anchor,256),'source_anchor_disposition':enum('retained-byte-locators','no-source-locator-in-closure'),'qualification_refs':arr(text()),'byte_disposition':text(),'omission_reasons':arr(text(),8)})
mapping=obj({'schema':{'const':'wls.retrieval-packet-mapping.v1'},'adapter_profile_ref':{'const':'wls:retrieval-native-evidence-packet.v1'},'native_packet_digest':digest,'entries':arr(entry),'execution_bindings':arr(obj({'occurrence_record':ref,'operation_ref':text(),'execution_id':text(),'result_id':text(),'native_record_digest':text()}),16),'native_claim_refs':{'type':'array','maxItems':0},'unrepresented_native_fields':arr(enum('retrieval-status','rankings','source-anchors','policy-audit','current-access'),5),'limitations':arr(text(512),16)})
sidecar=obj({'schema':{'const':'wls.retrieval-packet-sidecar.v1'},'adapter_profile_ref':{'const':'wls:retrieval-native-evidence-packet.v1'},**{k:text() for k in ['normalized_request_ref','semantic_snapshot_ref','build_manifest_ref','current_access_attestation_ref','candidate_manifest_ref','exposure_manifest_ref','native_packet_ref','mapping_manifest_ref']},'native_packet_digest':digest,'operation_status':enum('complete','partial'),'coverage':obj({'state':enum('complete','partial'),'reason_codes':arr(text(),32)})})
for name,value in [('wls.retrieval-packet-mapping.v1',mapping),('wls.retrieval-packet-sidecar.v1',sidecar)]:
 value={'$schema':'https://json-schema.org/draft/2020-12/schema','$id':name,**value};(out/(name+'.json')).write_text(json.dumps(value,indent=2)+'\n')
